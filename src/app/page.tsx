"use client";

import { useState, useEffect } from "react";
import { User } from "firebase/auth";
import { onAuth } from "@/lib/auth";
import TaskList from "@/components/TaskList";
import LoginScreen from "@/components/LoginScreen";

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuth((u) => {
      setUser(u);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  if (loading) {
    return (
      <main className="h-full w-full max-w-md mx-auto border-x border-neutral-100 flex items-center justify-center">
        <div className="w-4 h-4 border-2 border-neutral-200 border-t-black rounded-full animate-spin" />
      </main>
    );
  }

  return (
    <main className="h-full w-full">
      {user ? <TaskList /> : <LoginScreen />}
    </main>
  );
}
