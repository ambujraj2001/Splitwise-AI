import type { SupabaseClient } from "@supabase/supabase-js";
import { guessCategory, normalizeCategory } from "@/lib/splitwise/categorize";
import type { ExpenseDraft } from "@/lib/splitwise/expense-draft";
import { computeShares } from "@/lib/splitwise/splits";
import type { SplitType } from "@/types/database";

const SPLITS = new Set<SplitType>(["equal", "exact", "shares", "percent"]);

async function allowedIds(supabase: SupabaseClient, userId: string) {
  const ids = new Set<string>([userId]);
  const { data: friends } = await supabase
    .from("friendships")
    .select("user_id, friend_id")
    .eq("status", "accepted")
    .or(`user_id.eq.${userId},friend_id.eq.${userId}`);
  for (const f of friends ?? []) {
    ids.add(f.user_id === userId ? f.friend_id : f.user_id);
  }
  const { data: mine } = await supabase
    .from("group_members")
    .select("group_id")
    .eq("user_id", userId);
  const groupIds = (mine ?? []).map((g) => g.group_id);
  if (groupIds.length) {
    const { data: members } = await supabase
      .from("group_members")
      .select("user_id")
      .in("group_id", groupIds);
    for (const m of members ?? []) ids.add(m.user_id);
  }
  return ids;
}

export async function saveExpense(
  supabase: SupabaseClient,
  userId: string,
  draft: ExpenseDraft,
) {
  const description = draft.description?.trim();
  const amount = Number(draft.amount);
  const splitType = draft.splitType;
  if (!description || !Number.isFinite(amount) || amount <= 0) {
    return { error: "Enter a description and a valid amount." };
  }
  if (!SPLITS.has(splitType)) return { error: "Unknown split type." };

  const participants = (draft.participants ?? []).filter((p) => p.userId);
  if (!participants.length) return { error: "Select at least one person." };

  const allowed = await allowedIds(supabase, userId);
  if (!allowed.has(draft.paidBy)) return { error: "That payer is not someone you can split with." };
  if (participants.some((p) => !allowed.has(p.userId))) {
    return { error: "Someone in this split is not a friend or group member." };
  }

  const groupId = draft.groupId || null;
  if (groupId) {
    const { data: member } = await supabase
      .from("group_members")
      .select("user_id")
      .eq("group_id", groupId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!member) return { error: "You are not in that group." };
  }

  if (splitType === "exact") {
    const sum = participants.reduce((s, p) => s + Number(p.value ?? 0), 0);
    if (Math.abs(sum - amount) > 0.05) {
      return { error: `Exact amounts must add up to ₹${amount.toFixed(2)}.` };
    }
  }
  if (splitType === "percent") {
    const sum = participants.reduce((s, p) => s + Number(p.value ?? 0), 0);
    if (Math.abs(sum - 100) > 0.5) return { error: "Percents must add up to 100." };
  }
  if (splitType !== "equal" && participants.some((p) => !(Number(p.value) > 0))) {
    return { error: "Enter a value for each person in the split." };
  }

  const notes = draft.notes?.trim() || null;
  const category =
    normalizeCategory(draft.category) || guessCategory(description, notes) || "general";
  const shares = computeShares(
    amount,
    splitType,
    participants.map((p) => ({
      userId: p.userId,
      value: splitType === "equal" ? 1 : Number(p.value),
    })),
  );

  const { data: expense, error } = await supabase
    .from("expenses")
    .insert({
      description,
      amount,
      currency: draft.currency || "INR",
      category,
      paid_by: draft.paidBy,
      split_type: splitType,
      group_id: groupId,
      notes,
      created_by: userId,
    })
    .select("id")
    .single();

  if (error || !expense) return { error: error?.message || "Could not save expense" };

  const { error: shareError } = await supabase.from("expense_shares").insert(
    shares.map((s) => ({
      expense_id: expense.id,
      user_id: s.userId,
      owed_amount: s.owedAmount,
      share_value: s.shareValue,
    })),
  );
  if (shareError) return { error: shareError.message };

  await supabase.from("activities").insert({
    actor_id: userId,
    type: "expense_added",
    entity_type: "expense",
    entity_id: expense.id,
    group_id: groupId,
    summary: `Added "${description}" for ₹${amount.toFixed(2)}`,
  });

  return { ok: true as const, expenseId: expense.id as string, category };
}
