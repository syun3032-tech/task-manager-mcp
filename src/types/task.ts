export type TaskStatus = "none" | "in_progress" | "done";

export interface Task {
  id: string;
  title: string;
  parentId: string | null;
  status: TaskStatus;
  dueDate: string | null; // "YYYY-MM-DD"
  recurring: RecurringRule | null;
  order: number;
  createdAt: string;
  updatedAt: string;
  completedAt?: string | null;
  archived?: boolean;
  archivedAt?: string | null;
}

export interface RecurringRule {
  type: "daily" | "weekly" | "monthly";
  interval: number;
  dayOfWeek?: number; // 0=Sun, 1=Mon, ... 6=Sat (for weekly)
  dayOfMonth?: number; // 1-31 (for monthly)
}

export interface CalendarEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  color?: string;
}
