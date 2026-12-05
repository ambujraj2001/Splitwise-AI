"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronLeft, Copy } from "lucide-react";
import { AppHeader } from "@/components/layout/AppHeader";
import { Avatar } from "@/components/ui/Avatar";
import { createClient } from "@/lib/supabase/client";
import {
  computeNetBalances,
  simplifyDebts,
} from "@/lib/splitwise/balances";
import { CategoryMark } from "@/components/ui/CategoryMark";
import { formatMoney } from "@/lib/utils";
import type { Expense, Group, Profile } from "@/types/database";

export default function GroupDetailPage() {
  const params = useParams<{ id: string }>();
  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<Profile[]>([]);
  const [expenses, setExpenses] = useState<
    (Expense & { payer?: Profile })[]
  >([]);
  const [meId, setMeId] = useState<string>("");
  const [myNet, setMyNet] = useState(0);
  const [simplified, setSimplified] = useState<
    { from: string; to: string; amount: number; currency: string }[]
  >([]);
  const [names, setNames] = useState<Record<string, string>>({});

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      setMeId(user.id);

      const [{ data: g }, { data: memberships }, { data: exps }, { data: settlements }] =
        await Promise.all([
          supabase.from("groups").select("*").eq("id", params.id).single(),
          supabase
            .from("group_members")
            .select("user_id, profiles(*)")
            .eq("group_id", params.id),
          supabase
            .from("expenses")
            .select("*, expense_shares(user_id, owed_amount)")
            .eq("group_id", params.id)
            .is("deleted_at", null)
            .order("expense_date", { ascending: false }),
          supabase
            .from("settlements")
            .select("*")
            .eq("group_id", params.id),
        ]);

      setGroup(g);
      const memberProfiles = (memberships ?? []).map(
        (m) => m.profiles as unknown as Profile,
      );
      setMembers(memberProfiles);
      const nameMap: Record<string, string> = {};
      for (const p of memberProfiles) nameMap[p.id] = p.full_name;
      setNames(nameMap);

      const payerIds = [...new Set((exps ?? []).map((e) => e.paid_by))];
      const { data: payers } = payerIds.length
        ? await supabase.from("profiles").select("*").in("id", payerIds)
        : { data: [] };
      setExpenses(
        ((exps as Expense[]) ?? []).map((e) => ({
          ...e,
          amount: Number(e.amount),
          payer: (payers as Profile[] | null)?.find((p) => p.id === e.paid_by),
        })),
      );

      const ledger = (exps ?? []).map((e) => ({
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
      const currency = g?.name ? "INR" : "INR";
      const nets = computeNetBalances(ledger, settles, currency);
      setMyNet(nets[user.id] ?? 0);
      setSimplified(simplifyDebts(nets, currency));
    }
    void load();
  }, [params.id]);

  return (
    <>
      <AppHeader
        title={group?.name || "Group"}
        left={
          <Link href="/groups" className="p-1" aria-label="Back">
            <ChevronLeft size={24} />
          </Link>
        }
        right={
          <Link
            href={`/add-expense?group=${params.id}`}
            className="text-[13px] text-[var(--accent)]"
          >
            Add expense
          </Link>
        }
      />
      <div className="app-content">
        <div className="border-b border-[var(--sw-border)] px-4 py-4 text-center">
          <div className="text-sm text-[var(--sw-text-muted)]">
            In this group, you
            {myNet > 0.004 ? " are owed" : myNet < -0.004 ? " owe" : " are settled up"}
          </div>
          <div
            className={`text-2xl font-black ${
              myNet > 0.004
                ? "balance-owed"
                : myNet < -0.004
                  ? "balance-owe"
                  : "balance-settled"
            }`}
          >
            {formatMoney(Math.abs(myNet))}
          </div>
          {group?.invite_code && (
            <button
              type="button"
              className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[var(--sw-green)]"
              onClick={() => void navigator.clipboard.writeText(group.invite_code)}
            >
              <Copy size={14} /> Invite code: {group.invite_code}
            </button>
          )}
        </div>

        {simplified.length > 0 && (
          <>
            <div className="section-label">Balances</div>
            {simplified.map((e, i) => (
              <div key={i} className="list-row text-sm">
                <div className="flex-1">
                  <span className="font-bold">{names[e.to] || "Someone"}</span>
                  {" owes "}
                  <span className="font-bold">{names[e.from] || "Someone"}</span>
                </div>
                <div className="font-bold balance-owe">
                  {formatMoney(e.amount, e.currency)}
                </div>
              </div>
            ))}
            <div className="px-4 py-3">
              <Link href={`/settle?group=${params.id}`} className="btn btn-orange w-full">
                Settle up
              </Link>
            </div>
          </>
        )}

        <div className="section-label">Members</div>
        {members.map((m) => (
          <div key={m.id} className="list-row">
            <Avatar
              name={m.full_name}
              url={m.avatar_url}
              size={36}
              peers={members.map((x) => x.full_name)}
            />
            <div className="font-bold">{m.full_name}</div>
          </div>
        ))}

        <div className="section-label">Expenses</div>
        {expenses.length === 0 && (
          <div className="px-6 py-8 text-center text-sm text-[var(--sw-text-muted)]">
            No expenses yet
          </div>
        )}
        {expenses.map((e) => {
          return (
            <Link key={e.id} href={`/expenses/${e.id}`} className="list-row">
              <CategoryMark id={e.category} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-bold">{e.description}</div>
                <div className="truncate text-xs text-[var(--sw-text-muted)]">
                  {e.payer?.full_name || "Someone"} paid {formatMoney(e.amount, e.currency)}
                </div>
              </div>
              <div className="text-right text-xs text-[var(--sw-text-muted)]">
                {e.expense_date}
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
