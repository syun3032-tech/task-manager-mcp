"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { Task, CalendarEvent } from "@/types/task";
import { subscribeTasks, addTask, updateTask, deleteTask, autoArchiveStaleCompleted } from "@/lib/tasks";
import { fetchCalendarEvents } from "@/lib/calendar";
import { signOut } from "@/lib/auth";
import Link from "next/link";
import CalendarStrip from "./CalendarStrip";
import OutlinerItem from "./OutlinerItem";

export default function TaskList() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [calLoading, setCalLoading] = useState(true);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [calHeight, setCalHeight] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const calRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unsub = subscribeTasks(setTasks);
    return () => unsub();
  }, []);

  useEffect(() => {
    autoArchiveStaleCompleted(tasks).catch(() => {});
    const interval = setInterval(() => {
      autoArchiveStaleCompleted(tasks).catch(() => {});
    }, 60 * 1000);
    return () => clearInterval(interval);
  }, [tasks]);

  useEffect(() => {
    const load = () => {
      const now = new Date();
      const end = new Date(now);
      if (now.getHours() >= 22) {
        end.setDate(end.getDate() + 2);
      } else {
        end.setDate(end.getDate() + 1);
      }
      end.setHours(0, 0, 0, 0);
      fetchCalendarEvents(now.toISOString(), end.toISOString())
        .then(setEvents)
        .finally(() => setCalLoading(false));
    };
    load();
    const interval = setInterval(load, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!dragging) return;

    const handleMove = (clientY: number) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const headerHeight = 80;
      const newHeight = Math.max(60, Math.min(clientY - rect.top - headerHeight, rect.height - 150));
      setCalHeight(newHeight);
    };

    const onMouseMove = (e: MouseEvent) => { e.preventDefault(); handleMove(e.clientY); };
    const onTouchMove = (e: TouchEvent) => { handleMove(e.touches[0].clientY); };
    const onEnd = () => setDragging(false);

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onEnd);
    document.addEventListener("touchmove", onTouchMove);
    document.addEventListener("touchend", onEnd);
    return () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onEnd);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("touchend", onEnd);
    };
  }, [dragging]);

  const getChildren = useCallback(
    (parentId: string | null) =>
      tasks
        .filter((t) => t.parentId === parentId && !t.archived)
        .sort((a, b) => a.order - b.order),
    [tasks]
  );

  const getSiblings = useCallback(
    (task: Task) => getChildren(task.parentId),
    [getChildren]
  );

  const flattenTasks = useCallback(
    (parentId: string | null): Task[] => {
      const children = getChildren(parentId);
      const result: Task[] = [];
      for (const child of children) {
        result.push(child);
        result.push(...flattenTasks(child.id));
      }
      return result;
    },
    [getChildren]
  );

  const handleNewTask = async (afterTask: Task | null, asChild: boolean) => {
    let parentId: string | null = null;
    let order = 0;

    if (afterTask && asChild) {
      parentId = afterTask.id;
      const children = getChildren(afterTask.id);
      order = children.length > 0 ? children[children.length - 1].order + 1 : 0;
    } else if (afterTask) {
      parentId = afterTask.parentId;
      order = afterTask.order + 0.5;
    } else {
      const roots = getChildren(null);
      order = roots.length > 0 ? roots[roots.length - 1].order + 1 : 0;
    }

    const newTask = await addTask("", parentId, null, order);
    setFocusId(newTask.id);
  };

  const handleIndent = async (task: Task) => {
    const siblings = getSiblings(task);
    const idx = siblings.findIndex((t) => t.id === task.id);
    if (idx <= 0) return;
    const newParent = siblings[idx - 1];
    const newSiblings = getChildren(newParent.id);
    const newOrder = newSiblings.length > 0 ? newSiblings[newSiblings.length - 1].order + 1 : 0;
    await updateTask(task.id, { parentId: newParent.id, order: newOrder });
    setFocusId(task.id);
  };

  const handleOutdent = async (task: Task) => {
    if (!task.parentId) return;
    const parent = tasks.find((t) => t.id === task.parentId);
    if (!parent) return;
    await updateTask(task.id, { parentId: parent.parentId, order: parent.order + 0.5 });
    setFocusId(task.id);
  };

  const handleDelete = async (task: Task) => {
    if (task.title === "") {
      const flat = flattenTasks(null);
      const idx = flat.findIndex((t) => t.id === task.id);
      if (idx > 0) setFocusId(flat[idx - 1].id);
      await deleteTask(task.id);
    }
  };

  const handleNavigate = (task: Task, direction: "up" | "down") => {
    const flat = flattenTasks(null);
    const idx = flat.findIndex((t) => t.id === task.id);
    if (direction === "up" && idx > 0) setFocusId(flat[idx - 1].id);
    if (direction === "down" && idx < flat.length - 1) setFocusId(flat[idx + 1].id);
  };

  const now = new Date();
  const rootTasks = getChildren(null);

  return (
    <div ref={containerRef} className="flex flex-col h-full">
      {/* Header */}
      <div className="px-3 py-2 border-b border-neutral-100 shrink-0">
        <div className="flex items-center justify-between">
          <h1 className="text-sm font-bold tracking-tight">Tasks</h1>
          <button
            onClick={() => signOut()}
            className="text-[10px] text-neutral-300 hover:text-neutral-500 transition-colors"
          >
            ログアウト
          </button>
        </div>
        <p className="text-[10px] text-neutral-400 mt-0.5">
          {now.toLocaleDateString("ja-JP", { month: "short", day: "numeric", weekday: "short" })}
        </p>
        <p className="text-[9px] text-neutral-300 mt-1">
          Enter:追加 Tab:深く Shift+Tab:戻る
        </p>
      </div>

      {/* Calendar (resizable) */}
      <div
        ref={calRef}
        className="shrink-0 overflow-y-auto"
        style={calHeight !== null ? { height: `${calHeight}px` } : undefined}
      >
        <CalendarStrip
          events={events}
          loading={calLoading}
          onEventsUpdate={setEvents}
        />
      </div>

      {/* Drag handle */}
      <div
        onMouseDown={() => {
          if (calHeight === null && calRef.current) setCalHeight(calRef.current.offsetHeight);
          setDragging(true);
        }}
        onTouchStart={() => {
          if (calHeight === null && calRef.current) setCalHeight(calRef.current.offsetHeight);
          setDragging(true);
        }}
        className={`shrink-0 h-2 flex items-center justify-center cursor-row-resize border-y border-neutral-200 hover:bg-neutral-100 transition-colors ${dragging ? "bg-neutral-200" : ""}`}
      >
        <div className="w-8 h-0.5 bg-neutral-300 rounded-full" />
      </div>

      {/* Outliner */}
      <div className="flex-1 overflow-y-auto px-3 py-2">
        {rootTasks.length === 0 && tasks.length === 0 ? (
          <button
            onClick={() => handleNewTask(null, false)}
            className="w-full text-left py-3 text-sm text-neutral-300 hover:text-neutral-500"
          >
            + タスクを追加
          </button>
        ) : (
          rootTasks.map((task, idx) => (
            <OutlinerItem
              key={task.id}
              task={task}
              allTasks={tasks}
              getChildren={getChildren}
              focusId={focusId}
              onFocusHandled={() => setFocusId(null)}
              onEnter={(t) => handleNewTask(t, false)}
              onIndent={handleIndent}
              onOutdent={handleOutdent}
              onDeleteEmpty={handleDelete}
              onNavigate={handleNavigate}
              depth={0}
              isLast={idx === rootTasks.length - 1}
            />
          ))
        )}
      </div>

      {/* Footer */}
      <div className="border-t border-neutral-100 px-3 py-1.5 flex items-center justify-between shrink-0">
        <button
          onClick={() => handleNewTask(null, false)}
          className="text-[11px] text-neutral-300 hover:text-neutral-500 transition-colors"
        >
          + 追加
        </button>
        <div className="flex items-center gap-3">
          <Link
            href="/archive"
            className="text-xs text-neutral-500 hover:text-black transition-colors"
          >
            アーカイブ
          </Link>
          <Link
            href="/reports"
            className="text-sm text-black font-medium hover:underline transition-colors"
          >
            レポート →
          </Link>
        </div>
      </div>

      <div id="avatar-slot" className="shrink-0" />
    </div>
  );
}
