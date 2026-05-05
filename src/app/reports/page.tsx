"use client";

import { useState, useEffect } from "react";
import { User } from "firebase/auth";
import { onAuth } from "@/lib/auth";
import { Report, subscribeReports } from "@/lib/reports";
import LoginScreen from "@/components/LoginScreen";
import Link from "next/link";

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function categoryLabel(cat: string) {
  const map: Record<string, string> = {
    research: "リサーチ",
    summary: "要約",
    memo: "メモ",
    daily: "日報",
    weekly: "週報",
  };
  return map[cat] || cat;
}

export default function ReportsPage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState(todayStr());
  const [reports, setReports] = useState<Report[]>([]);

  useEffect(() => {
    const unsub = onAuth((u) => {
      setUser(u);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) return;
    const unsub = subscribeReports(date, setReports);
    return () => unsub();
  }, [user, date]);

  if (loading) {
    return (
      <main className="h-full flex items-center justify-center">
        <div className="w-4 h-4 border-2 border-neutral-200 border-t-black rounded-full animate-spin" />
      </main>
    );
  }

  if (!user) return <LoginScreen />;

  const prevDay = () => {
    const d = new Date(date + "T00:00:00");
    d.setDate(d.getDate() - 1);
    setDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
  };

  const nextDay = () => {
    const d = new Date(date + "T00:00:00");
    d.setDate(d.getDate() + 1);
    setDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
  };

  const isToday = date === todayStr();

  return (
    <main className="h-full flex flex-col">
      <div className="px-5 py-4 border-b-2 border-neutral-200">
        <div className="flex items-center justify-between">
          <Link href="/" className="text-base text-neutral-600 hover:text-black font-medium">
            ← Tasks
          </Link>
          <h1 className="text-xl font-bold text-black">レポート</h1>
          <div className="w-16" />
        </div>

        <div className="flex items-center justify-center gap-5 mt-3">
          <button onClick={prevDay} className="text-lg text-neutral-600 hover:text-black font-bold">←</button>
          <span className="text-lg font-bold text-black">
            {new Date(date + "T00:00:00").toLocaleDateString("ja-JP", { month: "long", day: "numeric", weekday: "short" })}
          </span>
          <button
            onClick={nextDay}
            disabled={isToday}
            className="text-lg text-neutral-600 hover:text-black disabled:text-neutral-200 font-bold"
          >
            →
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-6">
        {reports.length === 0 ? (
          <p className="text-xl text-neutral-500 text-center py-20 font-medium">
            この日のレポートはありません
          </p>
        ) : (
          <div className="space-y-8">
            {reports.map((report) => (
              <div key={report.id} className="border-2 border-black rounded-xl p-6">
                <div className="flex items-center gap-3 mb-4">
                  <span className="text-base px-4 py-1 bg-black text-white rounded-full font-bold">
                    {categoryLabel(report.category)}
                  </span>
                  <span className="text-base text-neutral-700 font-medium">
                    {new Date(report.createdAt).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })}
                  </span>
                </div>
                <h3 className="text-2xl font-black mb-4 text-black">{report.title}</h3>
                <div className="text-lg text-black whitespace-pre-wrap leading-8">
                  {report.content}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
