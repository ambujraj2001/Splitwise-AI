"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { AppHeader } from "@/components/layout/AppHeader";
import { Avatar } from "@/components/ui/Avatar";
import { createClient } from "@/lib/supabase/client";
import {
  balanceWithUser,
  computePairwise,
} from "@/lib/splitwise/balances";
import { CategoryMark } from "@/components/ui/CategoryMark";
import { formatMoney } from "@/lib/utils";
import type { Expense, Profile } from "@/types/database";

export default function FriendDetailPage() {
  const params = useParams<{ id: string }>();
  const [friend, setFriend] = useState<Profile | null>(null);
  const [meId, setMeId] = useState("");
  const [balance, setBalance] = useState(0);
  const [expenses, setExpenses] = useState<Expense[]>([]);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      setMeId(user.id);

      const [{ data: profile }, { data: expensesData }, { data: settlements }] =
        await Promise.all([
          supabase.from("profiles").select("*").eq("id", params.id).single(),
          supabase
            .from("expenses")
            .select("*, expense_shares(user_id, owed_amount)")
            .is("deleted_at", null)
            .order("expense_date", { ascending: false }),
          supabase.from("settlements").select("*"),
        ]);
      setFriend(profile);

      const related = (expensesData ?? []).filter((e) => {
        const shares =
          (e.expense_shares as { user_id: string }[] | null) ?? [];
        const ids = new Set([e.paid_by, ...shares.map((s) => s.user_id)]);
        return ids.has(user.id) && ids.has(params.id);
      });
      setExpenses(
        related.map((e) => ({ ...e, amount: Number(e.amount) })) as Expense[],
      );

      const ledger = (expensesData ?? []).map((e) => ({
        paidBy: e.paid_by as string,
        currency: (e.currency as string) || "INR",
        shares: (
          (e.expense_shares as { user_id: string; owed_amount: number }[]) ?? []
        ).map((s) => ({
          userId: s.user_id,
          owedAmount: Number(s.owed_amount),
        })),
      }));
      const settles = (settlements ?? []).map((s) => ({
        fromUser: s.from_user as string,
        toUser: s.to_user as string,
        amount: Number(s.amount),
        currency: (s.currency as string) || "INR",
      }));
      const edges = computePairwise(ledger, settles, "INR");
      setBalance(balanceWithUser(edges, user.id, params.id));
    }
    void load();
  }, [params.id]);

  return (
    <>
      <AppHeader
        title={friend?.full_name || "Friend"}
        left={
          <Link href="/friends" className="p-1" aria-label="Back">
            <ChevronLeft size={24} />
          </Link>
        }
      />
      <div className="app-content">
        <div className="flex flex-col items-center border-b border-[var(--sw-border)] px-4 py-6">
          <Avatar
            name={friend?.full_name || "?"}
            url={friend?.avatar_url}
            size={72}
          />
          <div className="mt-3 text-lg font-black">{friend?.full_name}</div>
          <div
            className={`mt-1 text-sm font-bold ${
              Math.abs(balance) < 0.005
                ? "balance-settled"
                : balance > 0
                  ? "balance-owed"
                  : "balance-owe"
            }`}
          >
            {Math.abs(balance) < 0.005
              ? "You are settled up"
              : balance > 0
                ? `owes you ${formatMoney(balance)}`
                : `you owe ${formatMoney(Math.abs(balance))}`}
          </div>
          <div className="mt-4 flex w-full gap-2">
            <Link
              href={`/add-expense`}
              className="btn btn-primary flex-1 !py-2.5 text-sm"
            >
              Add expense
            </Link>
            <Link
              href={`/settle?friend=${params.id}`}
              className="btn btn-orange flex-1 !py-2.5 text-sm"
            >
              Settle up
            </Link>
          </div>
        </div>

        <div className="section-label">Expenses</div>
        {expenses.length === 0 && (
          <div className="px-6 py-8 text-center text-sm text-[var(--sw-text-muted)]">
            No shared expenses yet
          </div>
        )}
        {expenses.map((e) => {
          return (
            <Link key={e.id} href={`/expenses/${e.id}`} className="list-row">
              <CategoryMark id={e.category} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-bold">{e.description}</div>
                <div className="text-xs text-[var(--sw-text-muted)]">
                  {e.paid_by === meId ? "you" : friend?.full_name} paid{" "}
                  {formatMoney(e.amount, e.currency)}
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
