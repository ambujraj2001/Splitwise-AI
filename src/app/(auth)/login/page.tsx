"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useState } from "react";
import { AuthScreen } from "@/components/auth/AuthScreen";
import { createClient } from "@/lib/supabase/client";

function LoginForm() {
  const router = useRouter();
  const search = useSearchParams();
  const next = search.get("next") || "/chat";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const id = email.trim().toLowerCase();
    if (id === "admin") {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: "admin", password }),
      });
      setLoading(false);
      if (!res.ok) {
        setError("Wrong password");
        return;
      }
      router.replace("/admin");
      router.refresh();
      return;
    }

    const supabase = createClient();
    const { error: err } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    setLoading(false);
    if (err) {
      setError(err.message);
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <AuthScreen
      title="Log in"
      hint="New here?"
      hintHref="/signup"
      hintLink="Sign up"
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <label className="text-[14px] text-[var(--ink-2)]">
          Email or ID
          <input
            className="field mt-2"
            type="text"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="text-[14px] text-[var(--ink-2)]">
          Password
          <input
            className="field mt-2"
            type="password"
            autoComplete="current-password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && (
          <p className="text-[14px] text-[var(--danger)]">{error}</p>
        )}
        <button className="btn btn-primary mt-2" disabled={loading} type="submit">
          {loading ? "Logging in…" : "Log in"}
        </button>
      </form>
    </AuthScreen>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="auth-screen">
          <section className="auth-panel text-[14px] text-[var(--muted)]">
            Loading
          </section>
        </main>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
