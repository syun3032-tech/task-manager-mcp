"use client";

import { useEffect, useMemo, useState } from "react";
import { User } from "firebase/auth";
import Link from "next/link";
import { onAuth } from "@/lib/auth";
import { subscribeArchivedTasks } from "@/lib/tasks";
import { Task } from "@/types/task";
import LoginScreen from "@/components/LoginScreen";

const SIXTY_DAYS_MS = 60 * 24 * 60 * 60 * 1000;

function dayKey(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatDayLabel(key: string) {
  const d = new Date(key + "T00:00:00");
  return d.toLocaleDateString("ja-JP", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "short",
  });
}

export default function ArchivePage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [archived, setArchived] = useState<Task[]>([]);

  useEffect(() => {
    const unsub = onAuth((u) => {
      setUser(u);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) return;
    const unsub = subscribeArchivedTasks(setArchived);
    return () => unsub();
  }, [user]);

  const grouped = useMemo(() => {
    const cutoff = Date.now() - SIXTY_DAYS_MS;
    const buckets = new Map<string, Task[]>();
    for (const t of archived) {
      const when = t.completedAt ?? t.archivedAt;
      if (!when) continue;
      if (new Date(when).getTime() < cutoff) continue;
      const key = dayKey(when);
      const list = buckets.get(key) ?? [];
      list.push(t);
      buckets.set(key, list);
    }
    return Array.from(buckets.entries())
      .map(([date, items]) => ({
        date,
        items: items.sort((a, b) => {
          const at = new Date(a.completedAt ?? a.archivedAt ?? 0).getTime();
          const bt = new Date(b.completedAt ?? b.archivedAt ?? 0).getTime();
          return bt - at;
        }),
      }))
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [archived]);

  if (loading) {
    return (
      <main className="h-full flex items-center justify-center">
        <div className="w-4 h-4 border-2 border-neutral-200 border-t-black rounded-full animate-spin" />
      </main>
    );
  }

  if (!user) return <LoginScreen />;

  const totalCount = grouped.reduce((n, g) => n + g.items.length, 0);

  return (
    <main className="h-full flex flex-col">
      <div className="px-5 py-4 border-b-2 border-neutral-200">
        <div className="flex items-center justify-between">
          <Link href="/" className="text-base text-neutral-600 hover:text-black font-medium">
            ← Tasks
          </Link>
          <h1 className="text-xl font-bold text-black">アーカイブ</h1>
          <div className="w-16" />
        </div>
        <p className="text-xs text-neutral-500 text-center mt-2">
          過去60日間 / {totalCount}件
        </p>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-6">
        {grouped.length === 0 ? (
          <p className="text-lg text-neutral-500 text-center py-20 font-medium">
            アーカイブされたタスクはまだありません
          </p>
        ) : (
          <div className="space-y-8 max-w-2xl mx-auto">
            {grouped.map((group) => (
              <section key={group.date}>
                <h2 className="text-base font-bold text-black mb-3 border-b border-neutral-200 pb-1">
                  {formatDayLabel(group.date)}
                  <span className="ml-2 text-xs text-neutral-400 font-normal">
                    {group.items.length}件
                  </span>
                </h2>
                <ul className="space-y-2">
                  {group.items.map((t) => (
                    <li key={t.id} className="flex items-start gap-3 text-sm">
                      <span className="text-neutral-400 mt-0.5 shrink-0">✓</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-black break-words">
                          {t.title || <span className="text-neutral-400">（無題）</span>}
                        </p>
                        {t.completedAt && (
                          <p className="text-[11px] text-neutral-400 mt-0.5">
                            {new Date(t.completedAt).toLocaleTimeString("ja-JP", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
