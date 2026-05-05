"use client";

import { useState } from "react";
import { CalendarEvent } from "@/types/task";
import { signIn, getGoogleAccessToken } from "@/lib/auth";
import { fetchCalendarEvents } from "@/lib/calendar";

function formatTime(iso: string, allDay: boolean): string {
  if (allDay) return "終日";
  const d = new Date(iso);
  return d.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });
}

function dateLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "今日";
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (d.toDateString() === tomorrow.toDateString()) return "明日";
  return d.toLocaleDateString("ja-JP", { month: "short", day: "numeric", weekday: "short" });
}

interface Props {
  events: CalendarEvent[];
  loading: boolean;
  onEventsUpdate: (events: CalendarEvent[]) => void;
}

export default function CalendarStrip({ events, loading, onEventsUpdate }: Props) {
  const [connecting, setConnecting] = useState(false);

  const hasToken = !!getGoogleAccessToken();

  const handleConnect = async () => {
    setConnecting(true);
    try {
      await signIn();
      const now = new Date();
      const end = new Date(now);
      if (now.getHours() >= 22) {
        end.setDate(end.getDate() + 2);
      } else {
        end.setDate(end.getDate() + 1);
      }
      end.setHours(0, 0, 0, 0);
      const newEvents = await fetchCalendarEvents(now.toISOString(), end.toISOString());
      onEventsUpdate(newEvents);
    } catch (e) {
      console.error("Calendar connect error:", e);
    } finally {
      setConnecting(false);
    }
  };

  if (loading) {
    return (
      <div className="border-b border-neutral-200 px-3 py-2">
        <div className="flex items-center gap-2 text-xs text-neutral-400">
          <span className="inline-block h-3 w-3 animate-pulse rounded-full bg-neutral-200" />
          カレンダー読み込み中...
        </div>
      </div>
    );
  }

  if (!hasToken || (events.length === 0 && !hasToken)) {
    return (
      <div className="border-b border-neutral-200 px-3 py-3">
        <button
          onClick={handleConnect}
          disabled={connecting}
          className="flex items-center gap-2 px-3 py-1.5 bg-black text-white text-xs rounded-full hover:bg-neutral-800 disabled:bg-neutral-400 transition-colors"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
            <line x1="16" y1="2" x2="16" y2="6"/>
            <line x1="8" y1="2" x2="8" y2="6"/>
            <line x1="3" y1="10" x2="21" y2="10"/>
          </svg>
          {connecting ? "連携中..." : "Googleカレンダーを連携"}
        </button>
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <div className="border-b border-neutral-200 px-3 py-2">
        <p className="text-xs text-neutral-400">予定なし</p>
      </div>
    );
  }

  const grouped = new Map<string, CalendarEvent[]>();
  for (const ev of events) {
    const label = dateLabel(ev.start);
    if (!grouped.has(label)) grouped.set(label, []);
    grouped.get(label)!.push(ev);
  }

  return (
    <div className="border-b border-neutral-200 px-3 py-2 space-y-1.5 max-h-[250px] overflow-y-auto">
      {Array.from(grouped.entries()).map(([label, evs]) => (
        <div key={label}>
          <p className="text-[10px] font-bold text-neutral-500 uppercase tracking-wide">{label}</p>
          <div className="space-y-0.5 mt-0.5">
            {evs.map((ev) => (
              <div key={ev.id} className="flex items-center gap-2 text-xs py-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-black shrink-0" />
                <span className="text-neutral-500 shrink-0 w-10 text-[10px]">
                  {formatTime(ev.start, ev.allDay)}
                </span>
                <span className="truncate text-neutral-900">{ev.title}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
