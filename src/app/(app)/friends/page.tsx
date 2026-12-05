"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { UserPlus } from "lucide-react";
import { AppHeader } from "@/components/layout/AppHeader";
import { Avatar } from "@/components/ui/Avatar";
import { createClient } from "@/lib/supabase/client";
import {
  computeNetBalances,
  computePairwise,
  simplifyDebts,
  balanceWithUser,
} from "@/lib/splitwise/balances";
import { formatMoney } from "@/lib/utils";
import type { Profile } from "@/types/database";

export default function FriendsPage() {
  const [me, setMe] = useState<Profile | null>(null);
  const [friends, setFriends] = useState<Profile[]>([]);
  const [pending, setPending] = useState<
    { id: string; profiles: Profile }[]
  >([]);
  const [nets, setNets] = useState<Record<string, number>>({});
  const [edges, setEdges] = useState<
    { from: string; to: string; amount: number; currency: string }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [inviteEmail, setInviteEmail] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const [{ data: profile }, { data: friendships }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).single(),
      supabase
        .from("friendships")
        .select("*")
        .or(`user_id.eq.${user.id},friend_id.eq.${user.id}`),
    ]);
    setMe(profile);

    const accepted = (friendships ?? []).filter((f) => f.status === "accepted");
    const pendingIn = (friendships ?? []).filter(
      (f) => f.status === "pending" && f.friend_id === user.id,
    );
    const friendIds = accepted.map((f) =>
      f.user_id === user.id ? f.friend_id : f.user_id,
    );
    const pendingIds = pendingIn.map((f) => f.user_id);

    const [{ data: friendProfiles }, { data: pendingProfiles }] =
      await Promise.all([
        friendIds.length
          ? supabase.from("profiles").select("*").in("id", friendIds)
          : Promise.resolve({ data: [] }),
        pendingIds.length
          ? supabase.from("profiles").select("*").in("id", pendingIds)
          : Promise.resolve({ data: [] }),
      ]);

    setFriends((friendProfiles as Profile[]) ?? []);
    setPending(
      pendingIn.map((f) => ({
        id: f.id,
        profiles:
          ((pendingProfiles as Profile[]) ?? []).find((p) => p.id === f.user_id)!,
      })).filter((p) => p.profiles),
    );

    const [{ data: expenses }, { data: settlements }] = await Promise.all([
      supabase
        .from("expenses")
        .select(
          "id, paid_by, currency, expense_shares(user_id, owed_amount)",
        )
        .is("deleted_at", null),
      supabase
        .from("settlements")
        .select("from_user, to_user, amount, currency"),
    ]);

    const ledger = (expenses ?? []).map((e) => ({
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

    const currency = profile?.default_currency || "INR";
    const net = computeNetBalances(ledger, settles, currency);
    const pairwise = computePairwise(ledger, settles, currency);
    const simplified = simplifyDebts(net, currency);
    setNets(net);
    setEdges(simplified.length ? simplified : pairwise);
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, []);

  const overall = nets[me?.id ?? ""] ?? 0;

  const rows = useMemo(() => {
    if (!me) return [];
    return friends
      .map((f) => ({
        friend: f,
        balance: balanceWithUser(edges, me.id, f.id),
      }))
      .sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));
  }, [friends, edges, me]);

  async function addFriend() {
    if (!inviteEmail.trim() || !me) return;
    setMsg(null);
    const supabase = createClient();
    const { data: profile } = await supabase
      .from("profiles")
      .select("id, full_name, email")
      .or(
        `email.ilike.%${inviteEmail.trim()}%,full_name.ilike.%${inviteEmail.trim()}%`,
      )
      .neq("id", me.id)
      .limit(1)
      .maybeSingle();
    if (!profile) {
      setMsg("No user found with that email/name.");
      return;
    }
    const { error } = await supabase.from("friendships").insert({
      user_id: me.id,
      friend_id: profile.id,
      status: "pending",
    });
    if (error) setMsg(error.message);
    else {
      setMsg(`Friend request sent to ${profile.full_name || profile.email}`);
      setInviteEmail("");
      setShowAdd(false);
      await load();
    }
  }

  async function acceptRequest(id: string) {
    const supabase = createClient();
    await supabase
      .from("friendships")
      .update({ status: "accepted" })
      .eq("id", id);
    await load();
  }

  return (
    <>
      <AppHeader
        title="Friends"
        right={
          <button
            type="button"
            className="rounded-full p-2 hover:bg-white/10"
            aria-label="Add friend"
            onClick={() => setShowAdd((v) => !v)}
          >
            <UserPlus size={22} />
          </button>
        }
      />
      <div className="app-content">
        <div className="border-b border-[var(--sw-border)] px-4 py-4 text-center">
          <div className="text-sm text-[var(--sw-text-muted)]">
            Overall, you
            {overall > 0.004
              ? " are owed"
              : overall < -0.004
                ? " owe"
                : " are settled up"}
          </div>
          <div
            className={`tabular text-[32px] leading-none font-medium ${
              overall > 0.004
                ? "balance-owed"
                : overall < -0.004
                  ? "balance-owe"
                  : "balance-settled"
            }`}
          >
            {loading
              ? "…"
              : Math.abs(overall) < 0.005
                ? formatMoney(0, me?.default_currency || "INR")
                : formatMoney(Math.abs(overall), me?.default_currency || "INR")}
          </div>
        </div>

        {showAdd && (
          <div className="border-b border-[var(--sw-border)] bg-[var(--sw-bg-muted)] px-4 py-3">
            <div className="flex gap-2">
              <input
                className="field"
                placeholder="Friend email or name"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-primary shrink-0"
                onClick={() => void addFriend()}
              >
                Add
              </button>
            </div>
            {msg && (
              <p className="mt-2 text-xs font-bold text-[var(--sw-text-muted)]">
                {msg}
              </p>
            )}
          </div>
        )}

        {pending.length > 0 && (
          <>
            <div className="section-label">Friend requests</div>
            {pending.map((p) => (
              <div key={p.id} className="list-row">
                <Avatar name={p.profiles.full_name} url={p.profiles.avatar_url} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold">{p.profiles.full_name}</div>
                  <div className="truncate text-xs text-[var(--sw-text-muted)]">
                    {p.profiles.email}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-primary !px-3 !py-2 text-xs"
                  onClick={() => void acceptRequest(p.id)}
                >
                  Accept
                </button>
              </div>
            ))}
          </>
        )}

        <div className="section-label">Friends</div>
        {loading && (
          <div className="px-4 py-8 text-center text-sm text-[var(--sw-text-muted)]">
            Loading…
          </div>
        )}
        {!loading && rows.length === 0 && (
          <div className="px-6 py-10 text-center">
            <p className="font-bold">No friends yet</p>
            <p className="mt-1 text-sm text-[var(--sw-text-muted)]">
              Add a friend to start splitting expenses — or ask AI in chat.
            </p>
          </div>
        )}
        {rows.map(({ friend, balance }) => (
          <Link
            key={friend.id}
            href={`/friends/${friend.id}`}
            className="list-row"
          >
            <Avatar
              name={friend.full_name}
              url={friend.avatar_url}
              peers={friends.map((f) => f.full_name)}
            />
            <div className="min-w-0 flex-1">
              <div className="truncate font-bold">{friend.full_name}</div>
              <div className="text-xs text-[var(--sw-text-muted)]">
                {Math.abs(balance) < 0.005
                  ? "settled up"
                  : balance > 0
                    ? "owes you"
                    : "you owe"}
              </div>
            </div>
            <div
              className={`text-sm font-bold ${
                Math.abs(balance) < 0.005
                  ? "balance-settled"
                  : balance > 0
                    ? "balance-owed"
                    : "balance-owe"
              }`}
            >
              {Math.abs(balance) < 0.005
                ? "settled up"
                : formatMoney(Math.abs(balance), me?.default_currency || "INR")}
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
