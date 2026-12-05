"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { AuthScreen } from "@/components/auth/AuthScreen";
import { createClient } from "@/lib/supabase/client";

export default function SignupPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const { data, error: err } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
      },
    });
    if (err) {
      setLoading(false);
      setError(err.message);
      return;
    }
    if (data.user) {
      await supabase.from("profiles").upsert({
        id: data.user.id,
        email,
        full_name: fullName,
      });
    }
    setLoading(false);
    router.replace("/chat");
    router.refresh();
  }

  return (
    <AuthScreen
      title="Sign up"
      hint="Already have an account?"
      hintHref="/login"
      hintLink="Log in"
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <label className="text-[14px] text-[var(--ink-2)]">
          Full name
          <input
            className="field mt-2"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
        </label>
        <label className="text-[14px] text-[var(--ink-2)]">
          Email
          <input
            className="field mt-2"
            type="email"
            autoComplete="email"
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
            autoComplete="new-password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && <p className="text-[14px] text-[var(--danger)]">{error}</p>}
        <button className="btn btn-primary mt-2" disabled={loading} type="submit">
          {loading ? "Creating account…" : "Sign up"}
        </button>
      </form>
    </AuthScreen>
  );
}
