"use client";

import { useState, useRef, useEffect } from "react";
import { Task, TaskStatus } from "@/types/task";
import { updateTask, cycleTaskStatus } from "@/lib/tasks";

interface Props {
  task: Task;
  allTasks: Task[];
  getChildren: (parentId: string | null) => Task[];
  focusId: string | null;
  onFocusHandled: () => void;
  onEnter: (task: Task) => void;
  onIndent: (task: Task) => void;
  onOutdent: (task: Task) => void;
  onDeleteEmpty: (task: Task) => void;
  onNavigate: (task: Task, direction: "up" | "down") => void;
  depth: number;
  isLast?: boolean;
}

function statusStyle(status: TaskStatus) {
  switch (status) {
    case "none":
      return "text-neutral-900";
    case "in_progress":
      return "text-neutral-900";
    case "done":
      return "text-neutral-300 line-through";
  }
}

export default function OutlinerItem({
  task,
  allTasks,
  getChildren,
  focusId,
  onFocusHandled,
  onEnter,
  onIndent,
  onOutdent,
  onDeleteEmpty,
  onNavigate,
  depth,
  isLast = false,
}: Props) {
  const [title, setTitle] = useState(task.title);
  const [collapsed, setCollapsed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const children = getChildren(task.id);
  const hasChildren = children.length > 0;
  const status = task.status || "none";
  const textStyle = statusStyle(status);

  useEffect(() => {
    setTitle(task.title);
  }, [task.title]);

  useEffect(() => {
    if (focusId === task.id && inputRef.current) {
      const raf = requestAnimationFrame(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          const len = inputRef.current.value.length;
          inputRef.current.setSelectionRange(len, len);
        }
        onFocusHandled();
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [focusId, task.id, onFocusHandled]);

  const handleBlur = () => {
    if (title !== task.title) {
      updateTask(task.id, { title });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const nativeEvent = e.nativeEvent;

    if (e.key === "Enter" && !nativeEvent.isComposing) {
      e.preventDefault();
      onEnter(task);
    }

    if (e.key === "Tab") {
      e.preventDefault();
      if (e.shiftKey) {
        onOutdent(task);
      } else {
        onIndent(task);
      }
    }

    if (e.key === "Backspace" && e.currentTarget.value === "") {
      e.preventDefault();
      onDeleteEmpty(task);
    }

    if (e.key === "ArrowUp" && !nativeEvent.isComposing) {
      e.preventDefault();
      onNavigate(task, "up");
    }

    if (e.key === "ArrowDown" && !nativeEvent.isComposing) {
      e.preventDefault();
      onNavigate(task, "down");
    }

    if (e.key === " " && title === "") {
      e.preventDefault();
      cycleTaskStatus(task.id);
    }
  };

  const handleCircleClick = () => {
    if (hasChildren) {
      setCollapsed(!collapsed);
    } else {
      cycleTaskStatus(task.id);
    }
  };

  const handleCircleDoubleClick = () => {
    cycleTaskStatus(task.id);
  };

  const circleSize = 24;
  const fontSize = "text-[14px]";

  const isExpanded = hasChildren && !collapsed;
  const circleFill = status === "done"
    ? "bg-neutral-200 border-neutral-200 text-neutral-400"
    : status === "in_progress"
    ? "bg-neutral-900 border-neutral-900 text-white"
    : "bg-white border-neutral-900 text-neutral-900";

  return (
    <div className="relative">
      {depth > 0 && (
        <div
          className="absolute border-l border-neutral-200"
          style={{
            left: `${depth * 16 + 6}px`,
            top: 0,
            bottom: isLast ? `calc(100% - ${circleSize / 2 + 10}px)` : 0,
          }}
        />
      )}

      {depth > 0 && (
        <div
          className="absolute border-t border-neutral-200"
          style={{
            left: `${depth * 16 + 6}px`,
            top: `${circleSize / 2 + 10}px`,
            width: "10px",
          }}
        />
      )}

      <div
        className="relative flex items-center gap-2 py-[6px]"
        style={{ paddingLeft: `${depth * 16 + (depth > 0 ? 14 : 2)}px` }}
      >
        <button
          onClick={handleCircleClick}
          onDoubleClick={handleCircleDoubleClick}
          className={`shrink-0 rounded-full border-2 flex items-center justify-center transition-all ${circleFill}`}
          style={{ width: `${circleSize}px`, height: `${circleSize}px` }}
        >
          {status === "done" ? (
            <svg width={circleSize * 0.4} height={circleSize * 0.4} viewBox="0 0 10 10" fill="none">
              <path d="M2 5L4 7L8 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : status === "in_progress" ? (
            <svg width={circleSize * 0.32} height={circleSize * 0.32} viewBox="0 0 10 10" fill="currentColor">
              <rect x="1" y="1" width="8" height="8" rx="1" />
            </svg>
          ) : (
            <svg
              width={circleSize * 0.32}
              height={circleSize * 0.32}
              viewBox="0 0 8 10"
              fill="currentColor"
              className={`transition-transform duration-150 ${isExpanded ? "rotate-90" : ""}`}
            >
              <path d="M1 1L7 5L1 9V1Z" />
            </svg>
          )}
        </button>

        <input
          ref={inputRef}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          placeholder="タスクを入力..."
          className={`flex-1 min-w-0 bg-transparent outline-none placeholder:text-neutral-200 ${fontSize} ${textStyle}`}
        />

        {task.dueDate && (
          <span className={`text-[10px] shrink-0 ${
            task.dueDate < new Date().toISOString().slice(0, 10) && status !== "done"
              ? "text-red-400" : "text-neutral-300"
          }`}>
            {formatDue(task.dueDate)}
          </span>
        )}

        {task.recurring && <span className="text-[10px] text-neutral-300 shrink-0">↻</span>}
      </div>

      {!collapsed && hasChildren && (
        <div className="relative">
          {children.map((child, idx) => (
            <OutlinerItem
              key={child.id}
              task={child}
              allTasks={allTasks}
              getChildren={getChildren}
              focusId={focusId}
              onFocusHandled={onFocusHandled}
              onEnter={onEnter}
              onIndent={onIndent}
              onOutdent={onOutdent}
              onDeleteEmpty={onDeleteEmpty}
              onNavigate={onNavigate}
              depth={depth + 1}
              isLast={idx === children.length - 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function formatDue(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const due = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diff = Math.floor((due.getTime() - today.getTime()) / 86400000);
  if (diff < 0) return `${-diff}日前`;
  if (diff === 0) return "今日";
  if (diff === 1) return "明日";
  return `${d.getMonth() + 1}/${d.getDate()}`;
}
