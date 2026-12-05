"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { AppHeader } from "@/components/layout/AppHeader";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/types/database";

function SettleForm() {
  const router = useRouter();
  const search = useSearchParams();
  const friendId = search.get("friend") || "";
  const groupId = search.get("group") || "";

  const [friends, setFriends] = useState<Profile[]>([]);
  const [toUser, setToUser] = useState(friendId);
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { data: friendships } = await supabase
        .from("friendships")
        .select("*")
        .eq("status", "accepted")
        .or(`user_id.eq.${user.id},friend_id.eq.${user.id}`);
      const ids = (friendships ?? []).map((f) =>
        f.user_id === user.id ? f.friend_id : f.user_id,
      );
      if (groupId) {
        const { data } = await supabase
          .from("group_members")
          .select("profiles(*)")
          .eq("group_id", groupId)
          .neq("user_id", user.id);
        setFriends(
          (data ?? [])
            .map((m) => m.profiles as unknown as Profile)
            .filter(Boolean),
        );
      } else if (ids.length) {
        const { data } = await supabase.from("profiles").select("*").in("id", ids);
        setFriends((data as Profile[]) ?? []);
      }
      if (friendId) setToUser(friendId);
    }
    void load();
  }, [friendId, groupId]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const value = Number(amount);
    if (!toUser || !Number.isFinite(value) || value <= 0) {
      setError("Choose a person and enter an amount.");
      return;
    }
    setSaving(true);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const { data, error: err } = await supabase
      .from("settlements")
      .insert({
        from_user: user.id,
        to_user: toUser,
        amount: value,
        currency: "INR",
        group_id: groupId || null,
        notes: notes || null,
        created_by: user.id,
      })
      .select("id")
      .single();
    if (err) {
      setSaving(false);
      setError(err.message);
      return;
    }
    const friend = friends.find((f) => f.id === toUser);
    await supabase.from("activities").insert({
      actor_id: user.id,
      type: "settlement",
      entity_type: "settlement",
      entity_id: data.id,
      group_id: groupId || null,
      summary: `Paid ${friend?.full_name || "someone"} ${value.toFixed(2)}`,
    });
    setSaving(false);
    router.replace(groupId ? `/groups/${groupId}` : `/friends/${toUser}`);
  }

  return (
    <>
      <AppHeader
        title="Settle up"
        left={
          <Link href="/friends" className="p-1" aria-label="Back">
            <ChevronLeft size={24} />
          </Link>
        }
      />
      <form onSubmit={onSubmit} className="app-content px-4 py-4">
        <div className="flex flex-col gap-3">
          <label className="text-sm font-bold">
            You paid
            <select
              className="field mt-1"
              value={toUser}
              onChange={(e) => setToUser(e.target.value)}
              required
            >
              <option value="">Select person</option>
              {friends.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.full_name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-bold">
            Amount
            <input
              className="field mt-1"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </label>
          <label className="text-sm font-bold">
            Notes
            <input
              className="field mt-1"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
          {error && (
            <p className="text-sm font-bold text-[var(--sw-danger)]">{error}</p>
          )}
          <button className="btn btn-orange" disabled={saving} type="submit">
            {saving ? "Saving…" : "Record payment"}
          </button>
        </div>
      </form>
    </>
  );
}

export default function SettlePage() {
  return (
    <Suspense fallback={<div className="p-6">Loading…</div>}>
      <SettleForm />
    </Suspense>
  );
}
