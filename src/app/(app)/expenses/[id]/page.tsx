"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { AppHeader } from "@/components/layout/AppHeader";
import { Avatar } from "@/components/ui/Avatar";
import { createClient } from "@/lib/supabase/client";
import { CategoryMark } from "@/components/ui/CategoryMark";
import { formatMoney } from "@/lib/utils";
import type { Expense, ExpenseShare, Profile } from "@/types/database";

export default function ExpenseDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [expense, setExpense] = useState<Expense | null>(null);
  const [shares, setShares] = useState<(ExpenseShare & { profile?: Profile })[]>(
    [],
  );
  const [payer, setPayer] = useState<Profile | null>(null);
  const [comments, setComments] = useState<
    { id: string; body: string; created_at: string; profile?: Profile }[]
  >([]);
  const [body, setBody] = useState("");
  const [meId, setMeId] = useState("");

  async function load() {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setMeId(user.id);

    const [{ data: exp }, { data: shareRows }, { data: commentRows }] =
      await Promise.all([
        supabase.from("expenses").select("*").eq("id", params.id).single(),
        supabase
          .from("expense_shares")
          .select("*, profiles(*)")
          .eq("expense_id", params.id),
        supabase
          .from("expense_comments")
          .select("*, profiles(*)")
          .eq("expense_id", params.id)
          .order("created_at"),
      ]);

    if (!exp) return;
    setExpense({ ...exp, amount: Number(exp.amount) } as Expense);
    const { data: p } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", exp.paid_by)
      .single();
    setPayer(p);
    setShares(
      (shareRows ?? []).map((s) => ({
        ...(s as ExpenseShare),
        owed_amount: Number(s.owed_amount),
        profile: s.profiles as unknown as Profile,
      })),
    );
    setComments(
      (commentRows ?? []).map((c) => ({
        id: c.id as string,
        body: c.body as string,
        created_at: c.created_at as string,
        profile: c.profiles as unknown as Profile,
      })),
    );
  }

  useEffect(() => {
    void load();
  }, [params.id]);

  async function addComment(e: FormEvent) {
    e.preventDefault();
    if (!body.trim() || !meId) return;
    const supabase = createClient();
    await supabase.from("expense_comments").insert({
      expense_id: params.id,
      user_id: meId,
      body: body.trim(),
    });
    setBody("");
    await load();
  }

  async function removeExpense() {
    const supabase = createClient();
    await supabase
      .from("expenses")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", params.id);
    router.back();
  }

  const categoryId = expense?.category || "general";

  return (
    <>
      <AppHeader
        title="Expense"
        left={
          <button type="button" className="p-1" onClick={() => router.back()}>
            <ChevronLeft size={24} />
          </button>
        }
      />
      <div className="app-content">
        <div className="border-b border-[var(--sw-border)] px-4 py-5 text-center">
          <CategoryMark id={categoryId} size={20} />
          <div className="mt-2 text-xl font-black">{expense?.description}</div>
          <div className="mt-2 tabular text-[28px] leading-none font-medium text-[var(--ink)]">
            {expense ? formatMoney(expense.amount, expense.currency) : "…"}
          </div>
          <div className="mt-2 text-sm text-[var(--sw-text-muted)]">
            {payer?.full_name || "Someone"} paid · {expense?.expense_date}
          </div>
        </div>

        <div className="section-label">Split details</div>
        {shares.map((s) => (
          <div key={s.id} className="list-row">
            <Avatar
              name={s.profile?.full_name || "?"}
              url={s.profile?.avatar_url}
              size={36}
            />
            <div className="flex-1 font-bold">
              {s.user_id === meId ? "you" : s.profile?.full_name}
            </div>
            <div className="text-sm font-bold">
              {formatMoney(s.owed_amount, expense?.currency)}
            </div>
          </div>
        ))}

        {expense?.notes && (
          <div className="px-4 py-3 text-sm text-[var(--sw-text-muted)]">
            Notes: {expense.notes}
          </div>
        )}

        <div className="section-label">Comments</div>
        {comments.map((c) => (
          <div key={c.id} className="list-row !items-start">
            <Avatar
              name={c.profile?.full_name || "?"}
              url={c.profile?.avatar_url}
              size={32}
            />
            <div>
              <div className="text-xs font-bold">{c.profile?.full_name}</div>
              <div className="text-sm">{c.body}</div>
            </div>
          </div>
        ))}
        <form onSubmit={addComment} className="flex gap-2 px-4 py-3">
          <input
            className="field"
            placeholder="Add a comment"
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <button className="btn btn-primary shrink-0" type="submit">
            Post
          </button>
        </form>

        <div className="px-4 py-4">
          <button
            type="button"
            className="btn btn-secondary w-full text-[var(--sw-danger)]"
            onClick={() => void removeExpense()}
          >
            Delete expense
          </button>
          <Link
            href="/chat"
            className="mt-3 block text-center text-sm font-bold text-[var(--sw-green)]"
          >
            Ask AI about this expense
          </Link>
        </div>
      </div>
    </>
  );
}
