"use client";

import { FormEvent, useEffect, useState } from "react";
import { Check, Lock, LogOut, RefreshCw, Shield, User, Users } from "lucide-react";
import { initials } from "@/lib/utils";

type AdminUser = {
  id: string;
  email?: string;
  name: string;
  created_at?: string;
};

export default function AdminPage() {
  const [authed, setAuthed] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<string>("");
  const [newPassword, setNewPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function loadUsers() {
    setLoading(true);
    const res = await fetch("/api/admin/users");
    setLoading(false);
    if (res.status === 401) {
      setAuthed(false);
      return;
    }
    const data = (await res.json()) as { users?: AdminUser[]; error?: string };
    if (!res.ok) {
      setError(data.error || "Failed to load users");
      return;
    }
    setAuthed(true);
    setUsers(data.users || []);
  }

  useEffect(() => {
    void loadUsers();
  }, []);

  async function onLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (!res.ok) {
      setError("Wrong password");
      return;
    }
    setPassword("");
    await loadUsers();
  }

  async function onReset(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    setError(null);
    if (!selected || newPassword.length < 6) {
      setError("Pick a user and enter a password (min 6 chars)");
      return;
    }
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: selected, password: newPassword }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setError(data.error || "Failed");
      return;
    }
    setMsg("Password updated");
    setNewPassword("");
  }

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    setAuthed(false);
    setUsers([]);
  }

  if (!authed) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[var(--page)] px-5">
        <div className="w-full max-w-md rounded-2xl bg-[var(--card)] p-6 shadow-[0_8px_24px_rgba(31,27,22,0.06)]">
          <div className="mb-4 grid h-10 w-10 place-items-center rounded-xl bg-[var(--sw-green-soft)] text-[var(--good)]">
            <Shield size={18} strokeWidth={1.75} />
          </div>
          <h1 className="text-[22px] font-medium text-[var(--ink)]">Admin</h1>
          <p className="mt-1 text-[14px] text-[var(--ink-2)]">
            Sign in to change a user password.
          </p>
          <form onSubmit={onLogin} className="mt-5 flex flex-col gap-3">
            <label className="text-[14px] text-[var(--ink-2)]">
              Password
              <input
                className="field mt-2"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                autoComplete="current-password"
                required
              />
            </label>
            {error && <p className="text-[14px] text-[var(--danger)]">{error}</p>}
            <button className="btn btn-primary" type="submit">
              Enter
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-dvh bg-[var(--page)]">
      <div className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 py-5">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-2xl bg-[var(--sw-green-soft)] text-[var(--good)]">
              <Shield size={18} strokeWidth={1.75} />
            </div>
            <div>
              <h1 className="text-[20px] font-medium leading-none text-[var(--ink)]">Admin</h1>
              <p className="mt-1 text-[13px] text-[var(--muted)]">
                {users.length} {users.length === 1 ? "user" : "users"}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 text-[14px] text-[var(--ink)]"
            onClick={() => void logout()}
          >
            <LogOut size={16} strokeWidth={1.75} />
            Log out
          </button>
        </header>

        <form
          onSubmit={onReset}
          className="rounded-2xl bg-[var(--sw-green-soft)] p-4"
        >
          <h2 className="text-[18px] font-medium text-[var(--ink)]">Change a password</h2>
          <p className="mt-1 text-[13px] text-[var(--ink-2)]">
            Pick a user and set a new password.
          </p>

          <label className="mt-4 block text-[14px] text-[var(--ink)]">
            User
            <span className="relative mt-2 block">
              <User
                size={16}
                strokeWidth={1.75}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
              />
              <select
                className="field pl-9"
                value={selected}
                onChange={(e) => setSelected(e.target.value)}
                required
              >
                <option value="">Select a user</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {(u.name || "No name") + " · " + (u.email || u.id.slice(0, 8))}
                  </option>
                ))}
              </select>
            </span>
          </label>

          <label className="mt-3 block text-[14px] text-[var(--ink)]">
            New password
            <span className="relative mt-2 block">
              <Lock
                size={16}
                strokeWidth={1.75}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
              />
              <input
                className="field pl-9"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password"
                minLength={6}
                required
              />
            </span>
          </label>

          {error && <p className="mt-3 text-[14px] text-[var(--danger)]">{error}</p>}
          {msg && <p className="mt-3 text-[14px] text-[var(--good)]">{msg}</p>}

          <button className="btn btn-primary mt-4 w-full" type="submit">
            <RefreshCw size={16} strokeWidth={1.75} />
            Change password
          </button>
        </form>

        <section className="overflow-hidden rounded-2xl bg-[var(--card)] shadow-[0_8px_24px_rgba(31,27,22,0.04)]">
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2 text-[16px] font-medium text-[var(--ink)]">
              <Users size={16} strokeWidth={1.75} />
              All users
            </div>
            <span className="rounded-full bg-[var(--raised)] px-2 py-0.5 text-[12px] text-[var(--ink-2)]">
              {users.length} {users.length === 1 ? "user" : "users"}
            </span>
          </div>
          {loading && (
            <p className="px-4 pb-4 text-[14px] text-[var(--muted)]">Loading</p>
          )}
          {users.map((u) => {
            const on = selected === u.id;
            return (
              <button
                key={u.id}
                type="button"
                className="flex w-full items-center gap-3 border-t border-[var(--line)] px-4 py-3 text-left"
                onClick={() => setSelected(u.id)}
              >
                <span
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-[13px]"
                  style={{
                    background: on ? "var(--sw-green-soft)" : "var(--raised)",
                    color: on ? "var(--good)" : "var(--ink-2)",
                  }}
                >
                  {initials(u.name || u.email || "?")}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] text-[var(--ink)]">
                    {u.name || "No name"}
                  </span>
                  <span className="block truncate text-[13px] text-[var(--muted)]">
                    {u.email}
                  </span>
                </span>
                {on && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#e7f6ee] px-2 py-1 text-[12px] text-[#16794c]">
                    <Check size={12} strokeWidth={2.5} />
                    Selected
                  </span>
                )}
              </button>
            );
          })}
        </section>
      </div>
    </main>
  );
}
