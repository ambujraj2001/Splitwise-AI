"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useMemo, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { AppHeader } from "@/components/layout/AppHeader";
import { createClient } from "@/lib/supabase/client";
import { ConfirmSplit } from "@/components/expenses/ConfirmSplit";
import { guessCategory } from "@/lib/splitwise/categorize";
import type { ExpenseDraft } from "@/lib/splitwise/expense-draft";
import { computeShares } from "@/lib/splitwise/splits";
import type { Group, Profile, SplitType } from "@/types/database";

function AddExpenseForm() {
  const router = useRouter();
  const search = useSearchParams();
  const presetGroup = search.get("group");

  const [me, setMe] = useState<Profile | null>(null);
  const [friends, setFriends] = useState<Profile[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [groupMembers, setGroupMembers] = useState<Profile[]>([]);

  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [groupId, setGroupId] = useState(presetGroup || "");
  const [paidBy, setPaidBy] = useState("");
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [splitType, setSplitType] = useState<SplitType>("equal");
  const [splitValues, setSplitValues] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [review, setReview] = useState<ExpenseDraft | null>(null);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const [{ data: profile }, { data: friendships }, { data: memberships }] =
        await Promise.all([
          supabase.from("profiles").select("*").eq("id", user.id).single(),
          supabase
            .from("friendships")
            .select("*")
            .eq("status", "accepted")
            .or(`user_id.eq.${user.id},friend_id.eq.${user.id}`),
          supabase
            .from("group_members")
            .select("groups(*)")
            .eq("user_id", user.id),
        ]);

      setMe(profile);
      setPaidBy(user.id);
      const nextSelected: Record<string, boolean> = { [user.id]: true };
      const friendIds = (friendships ?? []).map((f) =>
        f.user_id === user.id ? f.friend_id : f.user_id,
      );
      for (const id of friendIds) nextSelected[id] = true;
      setSelected(nextSelected);

      const { data: friendProfiles } = friendIds.length
        ? await supabase.from("profiles").select("*").in("id", friendIds)
        : { data: [] };
      setFriends((friendProfiles as Profile[]) ?? []);
      setGroups(
        (memberships ?? [])
          .map((m) => m.groups as unknown as Group)
          .filter(Boolean),
      );
    }
    void load();
  }, []);

  useEffect(() => {
    async function loadMembers() {
      if (!groupId) {
        setGroupMembers([]);
        return;
      }
      const supabase = createClient();
      const { data } = await supabase
        .from("group_members")
        .select("profiles(*)")
        .eq("group_id", groupId);
      const members = (data ?? [])
        .map((m) => m.profiles as unknown as Profile)
        .filter(Boolean);
      setGroupMembers(members);
      const next: Record<string, boolean> = {};
      for (const m of members) next[m.id] = true;
      setSelected(next);
      if (me) setPaidBy(me.id);
    }
    void loadMembers();
  }, [groupId, me]);

  const people = useMemo(() => {
    if (groupId) return groupMembers;
    const map = new Map<string, Profile>();
    if (me) map.set(me.id, me);
    for (const f of friends) map.set(f.id, f);
    return [...map.values()];
  }, [groupId, groupMembers, friends, me]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!me) return;
    const total = Number(amount);
    if (!description.trim() || !Number.isFinite(total) || total <= 0) {
      setError("Enter a description and valid amount.");
      return;
    }
    const participants = people
      .filter((p) => selected[p.id])
      .map((p) => ({
        userId: p.id,
        value: splitType === "equal" ? 1 : Number(splitValues[p.id] || 0),
      }));
    if (!participants.length) {
      setError("Select at least one person.");
      return;
    }
    if (participants.some((p) => splitType !== "equal" && !(p.value > 0))) {
      setError("Enter a value for each person in the split.");
      return;
    }
    if (splitType === "exact") {
      const sum = participants.reduce((s, p) => s + p.value, 0);
      if (Math.abs(sum - total) > 0.05) {
        setError(`Exact amounts must add up to ₹${total.toFixed(2)}.`);
        return;
      }
    }
    if (splitType === "percent") {
      const sum = participants.reduce((s, p) => s + p.value, 0);
      if (Math.abs(sum - 100) > 0.5) {
        setError("Percents must add up to 100.");
        return;
      }
    }

    setSaving(true);
    let category = guessCategory(description.trim(), notes.trim());
    if (!category) {
      category = "general";
      try {
        const catRes = await fetch("/api/categorize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            description: description.trim(),
            notes: notes.trim(),
          }),
        });
        if (catRes.ok) {
          const cat = (await catRes.json()) as { category?: string };
          if (cat.category) category = cat.category;
        }
      } catch {
        category = "general";
      }
    }

    const payer = paidBy || me.id;
    setReview({
      description: description.trim(),
      amount: total,
      currency: me.default_currency || "INR",
      category,
      notes: notes.trim() || null,
      paidBy: payer,
      paidByName:
        payer === me.id
          ? "You"
          : people.find((p) => p.id === payer)?.full_name || "You",
      splitType,
      groupId: groupId || null,
      participants: participants.map((p) => ({
        userId: p.userId,
        name: p.userId === me.id ? "You" : people.find((x) => x.id === p.userId)?.full_name || "Someone",
        value: p.value,
      })),
    });
    setSaving(false);
  }

  async function confirmSave() {
    if (!review || saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(review),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not save expense");
        setSaving(false);
        setReview(null);
        return;
      }
      router.replace(review.groupId ? `/groups/${review.groupId}` : "/friends");
    } catch {
      setError("Could not save expense");
      setSaving(false);
    }
  }

  return (
    <>
      <AppHeader
        title="Add an expense"
        left={
          <Link href="/friends" className="p-1" aria-label="Back">
            <ChevronLeft size={24} />
          </Link>
        }
      />
      <form onSubmit={onSubmit} className="app-content px-5 py-6">
        <div className="flex flex-col gap-5">
          <input
            className="field text-[18px]"
            placeholder="What was it for?"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
          />
          <label className="flex items-center gap-2">
            <span className="rupee text-[28px] text-[var(--ink)]">₹</span>
            <input
              className="field text-[28px] font-medium tabular"
              inputMode="decimal"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </label>

          <div>
            <div className="mb-2 text-[13px] text-[var(--ink-2)]">Split</div>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["equal", "Equal"],
                  ["exact", "Amount"],
                  ["shares", "Shares"],
                  ["percent", "Percent"],
                ] as [SplitType, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`h-9 rounded-lg px-3 text-[14px] ${
                    splitType === id
                      ? "bg-[var(--ink)] text-[var(--card)]"
                      : "bg-[var(--raised)] text-[var(--ink-2)]"
                  }`}
                  onClick={() => setSplitType(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 text-[13px] text-[var(--ink-2)]">With</div>
            <div className="flex flex-col gap-2">
              {people.map((p) => {
                const on = !!selected[p.id];
                const label = p.id === me?.id ? "You" : p.full_name;
                return (
                  <div key={p.id} className="flex items-center gap-2">
                    <button
                      type="button"
                      className={`h-9 rounded-lg px-3 text-[14px] ${
                        on
                          ? "bg-[var(--ink)] text-[var(--card)]"
                          : "bg-[var(--raised)] text-[var(--ink-2)]"
                      }`}
                      onClick={() =>
                        setSelected((s) => ({ ...s, [p.id]: !s[p.id] }))
                      }
                    >
                      {label}
                    </button>
                    {on && splitType !== "equal" && (
                      <label className="flex min-w-0 flex-1 items-center gap-2">
                        {splitType === "exact" && (
                          <span className="rupee text-[16px] text-[var(--ink)]">₹</span>
                        )}
                        <input
                          className="field tabular"
                          inputMode="decimal"
                          placeholder={
                            splitType === "percent"
                              ? "%"
                              : splitType === "shares"
                                ? "Shares"
                                : "0.00"
                          }
                          value={splitValues[p.id] ?? ""}
                          onChange={(e) =>
                            setSplitValues((v) => ({
                              ...v,
                              [p.id]: e.target.value,
                            }))
                          }
                        />
                        {splitType === "percent" && (
                          <span className="text-[14px] text-[var(--muted)]">%</span>
                        )}
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {groups.length > 0 && (
            <label className="text-[13px] text-[var(--ink-2)]">
              Group
              <select
                className="field mt-2"
                value={groupId}
                onChange={(e) => setGroupId(e.target.value)}
              >
                <option value="">No group</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="text-[13px] text-[var(--ink-2)]">
            Paid by
            <select
              className="field mt-2"
              value={paidBy}
              onChange={(e) => setPaidBy(e.target.value)}
            >
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id === me?.id ? "You" : p.full_name}
                </option>
              ))}
            </select>
          </label>

          <input
            className="field"
            placeholder="Notes, optional"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <p className="text-[13px] text-[var(--muted)]">
            {splitType === "exact"
              ? "Amounts must add up to the total."
              : splitType === "percent"
                ? "Percents must add up to 100."
                : splitType === "shares"
                  ? "Each person gets a share of the total."
                  : "Split equally."}{" "}
            Category is chosen from the description.
          </p>

          {error && (
            <p className="text-[14px] text-[var(--danger)]">{error}</p>
          )}

          <button className="btn btn-primary" disabled={saving} type="submit">
            {saving ? "Saving" : "Save"}
          </button>
        </div>
      </form>
      {review && (
        <div className="confirm-scrim">
        <ConfirmSplit
          description={review.description}
          amount={review.amount}
          paidByName={review.paidByName}
          category={review.category || "general"}
          lines={computeShares(review.amount, review.splitType, review.participants).map(
            (share) => ({
              name:
                review.participants.find((p) => p.userId === share.userId)?.name ||
                "Someone",
              owed: share.owedAmount,
            }),
          )}
          busy={saving}
          onYes={() => void confirmSave()}
          onNo={() => setReview(null)}
        />
        </div>
      )}
    </>
  );
}

export default function AddExpensePage() {
  return (
    <Suspense fallback={<div className="p-6">Loading…</div>}>
      <AddExpenseForm />
    </Suspense>
  );
}
