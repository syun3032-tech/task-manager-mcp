import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { readFileSync } from "fs";

function initFirebase() {
  if (getApps().length > 0) return getFirestore();

  const projectId = process.env.FIREBASE_PROJECT_ID;
  if (!projectId) {
    throw new Error("FIREBASE_PROJECT_ID env var is required");
  }

  const serviceAccountPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (serviceAccountPath) {
    const serviceAccount = JSON.parse(readFileSync(serviceAccountPath, "utf-8"));
    initializeApp({ credential: cert(serviceAccount) });
  } else {
    initializeApp({ projectId });
  }

  return getFirestore();
}

const COLLECTION = "tasks";
const REPORTS_COLLECTION = "reports";

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function calcNextDueDate(currentDueDate: string, rule: { type: string; interval: number }): string {
  const d = new Date(currentDueDate + "T00:00:00");
  switch (rule.type) {
    case "daily":
      d.setDate(d.getDate() + rule.interval);
      break;
    case "weekly":
      d.setDate(d.getDate() + 7 * rule.interval);
      break;
    case "monthly":
      d.setMonth(d.getMonth() + rule.interval);
      break;
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const server = new McpServer({
  name: "task-manager",
  version: "0.1.0",
});

// --- Task tools ---

server.tool("list_tasks", "List all tasks", {}, async () => {
  const db = initFirebase();
  const snapshot = await db.collection(COLLECTION).orderBy("order", "asc").get();
  const tasks = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  return { content: [{ type: "text" as const, text: JSON.stringify(tasks, null, 2) }] };
});

server.tool(
  "get_task",
  "Get a task by ID",
  { id: z.string().describe("Task ID") },
  async ({ id }) => {
    const db = initFirebase();
    const doc = await db.collection(COLLECTION).doc(id).get();
    if (!doc.exists) {
      return { content: [{ type: "text" as const, text: "Task not found" }], isError: true };
    }
    return { content: [{ type: "text" as const, text: JSON.stringify({ id: doc.id, ...doc.data() }, null, 2) }] };
  }
);

server.tool(
  "add_task",
  "Add a new task",
  {
    title: z.string().describe("Task title"),
    parentId: z.string().optional().describe("Parent task ID (for subtasks)"),
    dueDate: z.string().optional().describe("Due date in YYYY-MM-DD format"),
  },
  async ({ title, parentId, dueDate }) => {
    const db = initFirebase();
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const task = {
      id,
      title,
      parentId: parentId || null,
      status: "none",
      dueDate: dueDate || null,
      recurring: null,
      order: Date.now(),
      createdAt: now,
      updatedAt: now,
    };
    await db.collection(COLLECTION).doc(id).set(task);
    return { content: [{ type: "text" as const, text: `Task added: ${title} (ID: ${id})` }] };
  }
);

server.tool(
  "update_task",
  "Update a task (title, status, due date, parent)",
  {
    id: z.string().describe("Task ID"),
    title: z.string().optional().describe("New title"),
    status: z.enum(["none", "in_progress", "done"]).optional().describe("none | in_progress | done"),
    dueDate: z.string().optional().describe("New due date (YYYY-MM-DD)"),
    parentId: z.string().optional().describe("New parent task ID"),
  },
  async ({ id, ...updates }) => {
    const db = initFirebase();
    const filtered: Record<string, unknown> = { updatedAt: new Date().toISOString() };
    if (updates.title !== undefined) filtered.title = updates.title;
    if (updates.status !== undefined) filtered.status = updates.status;
    if (updates.dueDate !== undefined) filtered.dueDate = updates.dueDate;
    if (updates.parentId !== undefined) filtered.parentId = updates.parentId;

    await db.collection(COLLECTION).doc(id).update(filtered);
    return { content: [{ type: "text" as const, text: `Task updated (ID: ${id})` }] };
  }
);

server.tool(
  "delete_task",
  "Delete a task and its subtasks",
  { id: z.string().describe("Task ID to delete") },
  async ({ id }) => {
    const db = initFirebase();
    const children = await db.collection(COLLECTION).where("parentId", "==", id).get();
    const batch = db.batch();
    children.forEach((child) => batch.delete(child.ref));
    batch.delete(db.collection(COLLECTION).doc(id));
    await batch.commit();
    return { content: [{ type: "text" as const, text: `Task deleted (ID: ${id})` }] };
  }
);

server.tool(
  "complete_task",
  "Mark a task as done. If recurring, also creates the next occurrence.",
  { id: z.string().describe("Task ID") },
  async ({ id }) => {
    const db = initFirebase();
    const docRef = db.collection(COLLECTION).doc(id);
    const snap = await docRef.get();

    if (!snap.exists) {
      return { content: [{ type: "text" as const, text: "Task not found" }], isError: true };
    }

    const task = snap.data()!;
    await docRef.update({ status: "done", updatedAt: new Date().toISOString() });

    let msg = `Task completed: ${task.title}`;

    if (task.recurring && task.dueDate) {
      const nextDueDate = calcNextDueDate(task.dueDate, task.recurring);
      const nextId = crypto.randomUUID();
      const now = new Date().toISOString();
      await db.collection(COLLECTION).doc(nextId).set({
        id: nextId,
        title: task.title,
        parentId: task.parentId || null,
        status: "none",
        dueDate: nextDueDate,
        recurring: task.recurring,
        order: task.order,
        createdAt: now,
        updatedAt: now,
      });
      msg += ` → next: ${nextDueDate}`;
    }

    return { content: [{ type: "text" as const, text: msg }] };
  }
);

server.tool("get_today_tasks", "Get tasks due today (excluding done)", {}, async () => {
  const db = initFirebase();
  const today = todayStr();
  const snapshot = await db
    .collection(COLLECTION)
    .where("dueDate", "==", today)
    .where("status", "!=", "done")
    .get();

  const tasks = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  const summary = tasks.length === 0
    ? "No tasks for today"
    : `Today's tasks (${tasks.length}):\n${tasks.map((t: Record<string, unknown>) => `- ${t.title}`).join("\n")}`;

  return { content: [{ type: "text" as const, text: summary }] };
});

server.tool("get_overdue_tasks", "Get overdue tasks", {}, async () => {
  const db = initFirebase();
  const today = todayStr();
  const snapshot = await db
    .collection(COLLECTION)
    .where("dueDate", "<", today)
    .where("status", "!=", "done")
    .get();

  const tasks = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  const summary = tasks.length === 0
    ? "No overdue tasks"
    : `Overdue tasks (${tasks.length}):\n${tasks.map((t: Record<string, unknown>) => `- ${t.title} (due: ${t.dueDate})`).join("\n")}`;

  return { content: [{ type: "text" as const, text: summary }] };
});

server.tool(
  "set_recurring",
  "Set a recurring rule on a task",
  {
    id: z.string().describe("Task ID"),
    type: z.enum(["daily", "weekly", "monthly"]).describe("Recurrence type"),
    interval: z.number().default(1).describe("Interval (e.g. 2 = every 2 weeks)"),
    dayOfWeek: z.number().optional().describe("0=Sun..6=Sat (weekly only)"),
    dayOfMonth: z.number().optional().describe("1-31 (monthly only)"),
  },
  async ({ id, type, interval, dayOfWeek, dayOfMonth }) => {
    const db = initFirebase();
    const recurring: Record<string, unknown> = { type, interval };
    if (dayOfWeek !== undefined) recurring.dayOfWeek = dayOfWeek;
    if (dayOfMonth !== undefined) recurring.dayOfMonth = dayOfMonth;

    await db.collection(COLLECTION).doc(id).update({
      recurring,
      updatedAt: new Date().toISOString(),
    });
    return { content: [{ type: "text" as const, text: `Recurring set (${type}, every ${interval})` }] };
  }
);

server.tool(
  "search_tasks",
  "Search tasks by keyword in title",
  { keyword: z.string().describe("Search keyword") },
  async ({ keyword }) => {
    const db = initFirebase();
    const snapshot = await db.collection(COLLECTION).get();
    const kw = keyword.toLowerCase();
    const matched = snapshot.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }))
      .filter((t: Record<string, unknown>) => (t.title as string).toLowerCase().includes(kw));

    if (matched.length === 0) {
      return { content: [{ type: "text" as const, text: `No tasks matched "${keyword}"` }] };
    }
    return { content: [{ type: "text" as const, text: JSON.stringify(matched, null, 2) }] };
  }
);

server.tool("get_task_tree", "Get tasks as an indented tree", {}, async () => {
  const db = initFirebase();
  const snapshot = await db.collection(COLLECTION).orderBy("order", "asc").get();
  const tasks = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as Array<Record<string, unknown>>;

  function buildTree(parentId: string | null, depth: number): string {
    const children = tasks.filter((t) => t.parentId === parentId);
    if (children.length === 0) return "";

    return children
      .map((t) => {
        const indent = "  ".repeat(depth);
        const statusMark = t.status === "done" ? "[x]" : t.status === "in_progress" ? "[~]" : "[ ]";
        const due = t.dueDate ? ` (${t.dueDate})` : "";
        const recurring = t.recurring ? " ↻" : "";
        return `${indent}${statusMark} ${t.title}${due}${recurring}\n${buildTree(t.id as string, depth + 1)}`;
      })
      .join("");
  }

  const tree = buildTree(null, 0);
  return { content: [{ type: "text" as const, text: tree || "No tasks" }] };
});

// --- Report tools ---

server.tool(
  "save_report",
  "Save a research note or summary so the user can review it later in the app",
  {
    title: z.string().describe("Report title"),
    content: z.string().describe("Report body (Markdown supported)"),
    category: z.string().optional().describe("Category: research, summary, memo, daily, weekly, etc."),
  },
  async ({ title, content, category }) => {
    const db = initFirebase();
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const report = {
      id,
      title,
      content,
      category: category || "memo",
      date: todayStr(),
      createdAt: now,
    };
    await db.collection(REPORTS_COLLECTION).doc(id).set(report);
    return { content: [{ type: "text" as const, text: `Report saved: ${title}` }] };
  }
);

server.tool("get_today_reports", "Get reports created today", {}, async () => {
  const db = initFirebase();
  const today = todayStr();
  const snapshot = await db.collection(REPORTS_COLLECTION).where("date", "==", today).get();
  const reports = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  if (reports.length === 0) {
    return { content: [{ type: "text" as const, text: "No reports for today" }] };
  }
  return { content: [{ type: "text" as const, text: JSON.stringify(reports, null, 2) }] };
});

// --- Resources ---

server.resource("task-summary", "tasks://summary", async (uri) => {
  const db = initFirebase();
  const snapshot = await db.collection(COLLECTION).get();
  const tasks = snapshot.docs.map((doc) => doc.data());
  const total = tasks.length;
  const completed = tasks.filter((t) => t.status === "done").length;
  const today = todayStr();
  const overdue = tasks.filter((t) => {
    if (!t.dueDate || t.status === "done") return false;
    return t.dueDate < today;
  }).length;
  const todayTasks = tasks.filter((t) => t.dueDate === today && t.status !== "done").length;

  return {
    contents: [
      {
        uri: uri.href,
        text: `Task summary\nTotal: ${total}\nDone: ${completed}\nOpen: ${total - completed}\nDue today: ${todayTasks}\nOverdue: ${overdue}`,
        mimeType: "text/plain",
      },
    ],
  };
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Task Manager MCP Server running on stdio");
}

main().catch(console.error);
