import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  query,
  orderBy,
  writeBatch,
  getDocs,
  where,
  getDoc,
} from "firebase/firestore";
import { db } from "./firebase";
import { Task, TaskStatus, RecurringRule } from "@/types/task";
import { v4 as uuidv4 } from "uuid";

const COLLECTION = "tasks";

export function subscribeTasks(callback: (tasks: Task[]) => void) {
  const q = query(collection(db, COLLECTION), orderBy("order", "asc"));
  return onSnapshot(q, (snapshot) => {
    const tasks: Task[] = [];
    snapshot.forEach((d) => {
      const data = d.data();
      tasks.push({
        id: d.id,
        ...data,
        // Migrate old boolean `completed` field to `status`
        status: data.status || (data.completed ? "done" : "none"),
      } as Task);
    });
    callback(tasks);
  });
}

export async function addTask(
  title: string,
  parentId: string | null = null,
  dueDate: string | null = null,
  order: number = 0,
  recurring: RecurringRule | null = null
): Promise<Task> {
  const id = uuidv4();
  const now = new Date().toISOString();
  const task: Task = {
    id,
    title,
    parentId,
    status: "none",
    dueDate,
    recurring,
    order,
    createdAt: now,
    updatedAt: now,
  };
  await setDoc(doc(db, COLLECTION, id), task);
  return task;
}

export async function updateTask(id: string, updates: Partial<Omit<Task, "id" | "createdAt">>) {
  await updateDoc(doc(db, COLLECTION, id), {
    ...updates,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteTask(id: string) {
  const childrenQuery = query(collection(db, COLLECTION), where("parentId", "==", id));
  const childrenSnap = await getDocs(childrenQuery);
  const batch = writeBatch(db);
  childrenSnap.forEach((child) => {
    batch.delete(child.ref);
  });
  batch.delete(doc(db, COLLECTION, id));
  await batch.commit();
}

/** Cycle status: none → in_progress → done → none */
export function nextStatus(current: TaskStatus): TaskStatus {
  const cycle: TaskStatus[] = ["none", "in_progress", "done"];
  const idx = cycle.indexOf(current);
  return cycle[(idx + 1) % cycle.length];
}

/** Calculate next due date based on recurring rule */
export function calcNextDueDate(currentDueDate: string, rule: RecurringRule): string {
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

export async function cycleTaskStatus(id: string) {
  const snap = await getDoc(doc(db, COLLECTION, id));
  if (!snap.exists()) return;

  const task = snap.data() as Task;
  const currentStatus = task.status || "none";
  const newStatus = nextStatus(currentStatus);

  const updates: Partial<Omit<Task, "id" | "createdAt">> = { status: newStatus };
  if (newStatus === "done") {
    updates.completedAt = new Date().toISOString();
  } else {
    updates.completedAt = null;
    updates.archived = false;
    updates.archivedAt = null;
  }

  await updateTask(id, updates);

  if (newStatus === "done" && task.recurring && task.dueDate) {
    const nextDueDate = calcNextDueDate(task.dueDate, task.recurring);
    await addTask(task.title, task.parentId, nextDueDate, task.order, task.recurring);
  }
}

/** 2 hours in ms — delay after completion before a task auto-archives. */
export const ARCHIVE_DELAY_MS = 2 * 60 * 60 * 1000;

export async function autoArchiveStaleCompleted(tasks: Task[]): Promise<number> {
  const now = Date.now();
  const stale = tasks.filter((t) => {
    if (t.archived) return false;
    if (t.status !== "done") return false;
    if (!t.completedAt) return false;
    return now - new Date(t.completedAt).getTime() >= ARCHIVE_DELAY_MS;
  });
  if (stale.length === 0) return 0;

  const batch = writeBatch(db);
  const nowIso = new Date().toISOString();
  stale.forEach((t) => {
    batch.update(doc(db, COLLECTION, t.id), {
      archived: true,
      archivedAt: nowIso,
      updatedAt: nowIso,
    });
  });
  await batch.commit();
  return stale.length;
}

export function subscribeArchivedTasks(callback: (tasks: Task[]) => void) {
  const q = query(collection(db, COLLECTION), where("archived", "==", true));
  return onSnapshot(q, (snapshot) => {
    const tasks: Task[] = [];
    snapshot.forEach((d) => {
      tasks.push({ id: d.id, ...d.data() } as Task);
    });
    callback(tasks);
  });
}

export async function reorderTasks(taskIds: string[]) {
  const batch = writeBatch(db);
  taskIds.forEach((id, index) => {
    batch.update(doc(db, COLLECTION, id), { order: index, updatedAt: new Date().toISOString() });
  });
  await batch.commit();
}
