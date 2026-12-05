import { tool } from "@langchain/core/tools";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { guessCategory, normalizeCategory } from "@/lib/splitwise/categorize";
import {
  computeNetBalances,
  computePairwise,
  simplifyDebts,
} from "@/lib/splitwise/balances";
import type { SplitType } from "@/types/database";

type Ctx = {
  supabase: SupabaseClient;
  userId: string;
};

async function resolvePeople(ctx: Ctx, names: string[]) {
  const { data: friends } = await ctx.supabase
    .from("friendships")
    .select("user_id, friend_id, status")
    .eq("status", "accepted")
    .or(`user_id.eq.${ctx.userId},friend_id.eq.${ctx.userId}`);

  const ids = new Set<string>([ctx.userId]);
  for (const f of friends ?? []) {
    ids.add(f.user_id === ctx.userId ? f.friend_id : f.user_id);
  }

  const { data: groups } = await ctx.supabase
    .from("group_members")
    .select("group_id")
    .eq("user_id", ctx.userId);
  const groupIds = (groups ?? []).map((g) => g.group_id);
  if (groupIds.length) {
    const { data: members } = await ctx.supabase
      .from("group_members")
      .select("user_id")
      .in("group_id", groupIds);
    for (const m of members ?? []) ids.add(m.user_id);
  }

  const { data: profiles } = await ctx.supabase
    .from("profiles")
    .select("id, full_name, email")
    .in("id", [...ids]);

  const found: { id: string; name: string }[] = [];
  for (const name of names) {
    const q = name.trim().toLowerCase();
    if (!q || q === "me" || q === "myself" || q === "i") {
      found.push({ id: ctx.userId, name: "me" });
      continue;
    }
    const match = (profiles ?? []).find(
      (p) =>
        p.full_name?.toLowerCase().includes(q) ||
        p.email?.toLowerCase().includes(q),
    );
    if (match) found.push({ id: match.id, name: match.full_name || match.email || name });
  }
  return { found, profiles: profiles ?? [] };
}

export function createSplitwiseTools(ctx: Ctx) {
  const listFriends = tool(
    async () => {
      const { data: friendships } = await ctx.supabase
        .from("friendships")
        .select("id, user_id, friend_id, status")
        .eq("status", "accepted")
        .or(`user_id.eq.${ctx.userId},friend_id.eq.${ctx.userId}`);
      const otherIds = (friendships ?? []).map((f) =>
        f.user_id === ctx.userId ? f.friend_id : f.user_id,
      );
      if (!otherIds.length) return JSON.stringify({ friends: [] });
      const { data: profiles } = await ctx.supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("id", otherIds);
      return JSON.stringify({ friends: profiles ?? [] });
    },
    {
      name: "list_friends",
      description: "List the current user's accepted friends.",
      schema: z.object({}),
    },
  );

  const listGroups = tool(
    async () => {
      const { data: memberships } = await ctx.supabase
        .from("group_members")
        .select("group_id")
        .eq("user_id", ctx.userId);
      const ids = (memberships ?? []).map((m) => m.group_id);
      if (!ids.length) return JSON.stringify({ groups: [] });
      const { data: groups } = await ctx.supabase
        .from("groups")
        .select("id, name, type, invite_code")
        .in("id", ids)
        .order("name");
      return JSON.stringify({ groups: groups ?? [] });
    },
    {
      name: "list_groups",
      description: "List groups the current user belongs to.",
      schema: z.object({}),
    },
  );

  const getBalances = tool(
    async ({ groupName, friendName }) => {
      let groupId: string | null = null;
      if (groupName) {
        const { data: memberships } = await ctx.supabase
          .from("group_members")
          .select("group_id, groups(id, name)")
          .eq("user_id", ctx.userId);
        const match = (memberships ?? []).find((m) => {
          const g = m.groups as unknown as { name: string } | null;
          return g?.name?.toLowerCase().includes(groupName.toLowerCase());
        });
        groupId = match?.group_id ?? null;
        if (!groupId) return JSON.stringify({ error: `Group not found: ${groupName}` });
      }

      let expenseQuery = ctx.supabase
        .from("expenses")
        .select("id, paid_by, amount, currency, group_id, expense_shares(user_id, owed_amount)")
        .is("deleted_at", null);
      let settlementQuery = ctx.supabase
        .from("settlements")
        .select("from_user, to_user, amount, currency, group_id");

      if (groupId) {
        expenseQuery = expenseQuery.eq("group_id", groupId);
        settlementQuery = settlementQuery.eq("group_id", groupId);
      }

      const [{ data: expenses }, { data: settlements }] = await Promise.all([
        expenseQuery,
        settlementQuery,
      ]);

      const ledger = (expenses ?? []).map((e) => ({
        paidBy: e.paid_by as string,
        currency: e.currency as string,
        shares: ((e.expense_shares as { user_id: string; owed_amount: number }[]) ?? []).map(
          (s) => ({ userId: s.user_id, owedAmount: Number(s.owed_amount) }),
        ),
      }));
      const settles = (settlements ?? []).map((s) => ({
        fromUser: s.from_user as string,
        toUser: s.to_user as string,
        amount: Number(s.amount),
        currency: s.currency as string,
      }));

      const { data: meProfile } = await ctx.supabase
        .from("profiles")
        .select("default_currency")
        .eq("id", ctx.userId)
        .maybeSingle();
      const currency =
        meProfile?.default_currency || ledger[0]?.currency || "INR";
      const nets = computeNetBalances(ledger, settles, currency);
      const pairwise = computePairwise(ledger, settles, currency);
      const simplified = simplifyDebts(nets, currency);
      const money = (n: number) =>
        currency === "INR" ? `₹${Math.abs(n).toFixed(2)}` : `${Math.abs(n).toFixed(2)} ${currency}`;

      const ids = new Set<string>([ctx.userId, ...Object.keys(nets)]);
      const { data: profiles } = await ctx.supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", [...ids]);
      const nameOf = (id: string) =>
        profiles?.find((p) => p.id === id)?.full_name ?? id.slice(0, 6);

      let focus = null;
      if (friendName) {
        const { found } = await resolvePeople(ctx, [friendName]);
        const other = found.find((f) => f.id !== ctx.userId);
        if (other) {
          const edge = pairwise.find(
            (e) =>
              (e.from === ctx.userId && e.to === other.id) ||
              (e.from === other.id && e.to === ctx.userId),
          );
          const amount = edge
            ? edge.from === ctx.userId
              ? edge.amount
              : -edge.amount
            : 0;
          focus = {
            friend: other.name,
            youAreOwed: amount,
            summary:
              amount > 0
                ? `${other.name} owes you ${money(amount)}`
                : amount < 0
                  ? `You owe ${other.name} ${money(amount)}`
                  : `Settled up with ${other.name}`,
          };
        }
      }

      return JSON.stringify({
        currency,
        yourNet: nets[ctx.userId] ?? 0,
        nets: Object.fromEntries(
          Object.entries(nets).map(([id, n]) => [nameOf(id), n]),
        ),
        simplified: simplified.map((e) => ({
          creditor: nameOf(e.from),
          debtor: nameOf(e.to),
          amount: e.amount,
          currency: e.currency,
        })),
        focus,
      });
    },
    {
      name: "get_balances",
      description:
        "Get balances for the user overall, optionally filtered by group name or focused on a friend.",
      schema: z.object({
        groupName: z.string().optional().describe("Optional group name filter"),
        friendName: z.string().optional().describe("Optional friend name to focus on"),
      }),
    },
  );

  const addExpense = tool(
    async ({
      description,
      amount,
      paidByName,
      participantNames,
      splitType,
      splits,
      groupName,
      currency,
      category,
      notes,
    }) => {
      const named = (participantNames ?? []).map((n) => n.trim()).filter(Boolean);
      const { found, profiles } = await resolvePeople(ctx, [
        paidByName || "me",
        ...(named.length ? named : ["me"]),
      ]);
      const names = named.length
        ? named
        : [
            "me",
            ...profiles
              .filter((p) => p.id !== ctx.userId && p.full_name)
              .map((p) => p.full_name as string),
          ];
      if (!found.length) {
        return JSON.stringify({ error: "Could not resolve any people." });
      }
      const paidBy =
        found.find((f) =>
          (paidByName || "me").toLowerCase() === "me"
            ? f.id === ctx.userId
            : f.name.toLowerCase().includes((paidByName || "").toLowerCase()),
        )?.id ?? ctx.userId;

      const resolvedParticipants: { userId: string }[] = [];
      for (const n of names) {
        if (n.toLowerCase() === "me" || n.toLowerCase() === "i") {
          resolvedParticipants.push({ userId: ctx.userId });
          continue;
        }
        const { found: one } = await resolvePeople(ctx, [n]);
        const hit = one[0];
        if (hit) resolvedParticipants.push({ userId: hit.id });
      }
      const uniq = [
        ...new Map(resolvedParticipants.map((p) => [p.userId, p])).values(),
      ];
      if (!uniq.length) uniq.push({ userId: ctx.userId });

      let groupId: string | null = null;
      if (groupName) {
        const { data: memberships } = await ctx.supabase
          .from("group_members")
          .select("group_id, groups(name)")
          .eq("user_id", ctx.userId);
        const match = (memberships ?? []).find((m) => {
          const g = m.groups as unknown as { name: string } | null;
          return g?.name?.toLowerCase().includes(groupName.toLowerCase());
        });
        if (!match) return JSON.stringify({ error: `Group not found: ${groupName}` });
        groupId = match.group_id;
      }

      const type = (splitType || "equal") as SplitType;
      let participants: { userId: string; value?: number }[] = uniq.map((p) => ({
        userId: p.userId,
      }));

      if (type !== "equal") {
        if (!splits?.length) {
          return JSON.stringify({
            error:
              "This split needs a value for each person. exact: rupee amounts that add up to the total. percent: percents that add up to 100. shares: a count for each person.",
          });
        }
        const valued: { userId: string; value: number }[] = [];
        for (const row of splits) {
          const q = row.name.trim().toLowerCase();
          const person =
            q === "me" || q === "i" || q === "myself"
              ? { id: ctx.userId }
              : (await resolvePeople(ctx, [row.name])).found[0];
          if (!person) {
            return JSON.stringify({ error: `Could not find ${row.name}` });
          }
          valued.push({ userId: person.id, value: row.value });
        }
        participants = [...new Map(valued.map((p) => [p.userId, p])).values()];
      }

      const total = Number(amount);
      if (type === "exact") {
        const sum = participants.reduce((s, p) => s + (p.value ?? 0), 0);
        if (Math.abs(sum - total) > 0.05) {
          return JSON.stringify({
            error: `Exact amounts must add up to ₹${total.toFixed(2)}. They add up to ₹${sum.toFixed(2)}.`,
          });
        }
      }
      if (type === "percent") {
        const sum = participants.reduce((s, p) => s + (p.value ?? 0), 0);
        if (Math.abs(sum - 100) > 0.5) {
          return JSON.stringify({
            error: `Percents must add up to 100. They add up to ${sum}.`,
          });
        }
      }

      const chosenCategory =
        normalizeCategory(category) ||
        guessCategory(description, notes) ||
        "general";
      const nameOf = (id: string) => {
        if (id === ctx.userId) return "You";
        const hit = profiles.find((p) => p.id === id);
        return hit?.full_name || "Someone";
      };

      return JSON.stringify({
        confirm: true,
        reply:
          "A Yes/No card is on screen. Tell the user to tap Yes to save or No to cancel. Do not say the expense was saved.",
        draft: {
          description,
          amount: total,
          currency: currency || "INR",
          category: chosenCategory,
          notes: notes || null,
          paidBy,
          paidByName: nameOf(paidBy),
          splitType: type,
          groupId,
          participants: participants.map((p) => ({
            userId: p.userId,
            name: nameOf(p.userId),
            value: type === "equal" ? 1 : p.value,
          })),
        },
      });
    },
    {
      name: "add_expense",
      description:
        "Prepare an expense in INR (₹) for a Yes/No confirmation. This does not save it. Use friend names or 'me'. Default split is equal. For exact, percent, or shares, pass splits with a value per person.",
      schema: z.object({
        description: z.string(),
        amount: z.number().positive().describe("Total in rupees"),
        paidByName: z.string().optional().describe("Who paid. Defaults to me."),
        participantNames: z
          .array(z.string())
          .optional()
          .describe("People in an equal split. Omit this to include me and every friend."),
        splitType: z.enum(["equal", "exact", "shares", "percent"]).optional(),
        splits: z
          .array(
            z.object({
              name: z.string().describe("Person name, or me"),
              value: z
                .number()
                .describe("Exact rupees, a percent, or a share count"),
            }),
          )
          .optional()
          .describe(
            "Required unless the split is equal. exact: rupee amounts that sum to the total. percent: percents that sum to 100. shares: a count for each person.",
          ),
        groupName: z.string().optional(),
        currency: z.string().optional().describe("Always INR unless the user names another currency."),
        category: z
          .string()
          .optional()
          .describe(
            "food, groceries, rent, utilities, transport, entertainment, travel, shopping, health, other, or general. Infer from the description when the user does not say.",
          ),
        notes: z.string().optional(),
      }),
    },
  );

  const createGroup = tool(
    async ({ name, type, memberNames }) => {
      const { data: group, error } = await ctx.supabase
        .from("groups")
        .insert({
          name,
          type: type || "other",
          created_by: ctx.userId,
        })
        .select("id, invite_code")
        .single();
      if (error || !group) {
        return JSON.stringify({ error: error?.message || "Failed to create group" });
      }
      await ctx.supabase.from("group_members").insert({
        group_id: group.id,
        user_id: ctx.userId,
        role: "owner",
      });
      if (memberNames?.length) {
        const { found } = await resolvePeople(ctx, memberNames);
        const rows = found
          .filter((f) => f.id !== ctx.userId)
          .map((f) => ({
            group_id: group.id,
            user_id: f.id,
            role: "member" as const,
          }));
        if (rows.length) await ctx.supabase.from("group_members").insert(rows);
      }
      await ctx.supabase.from("activities").insert({
        actor_id: ctx.userId,
        type: "group_created",
        entity_type: "group",
        entity_id: group.id,
        group_id: group.id,
        summary: `Created group "${name}"`,
      });
      return JSON.stringify({ ok: true, groupId: group.id, inviteCode: group.invite_code });
    },
    {
      name: "create_group",
      description: "Create a new group and optionally add friends by name.",
      schema: z.object({
        name: z.string(),
        type: z.enum(["home", "trip", "couple", "other"]).optional(),
        memberNames: z.array(z.string()).optional(),
      }),
    },
  );

  const addFriend = tool(
    async ({ emailOrName }) => {
      const q = emailOrName.trim().toLowerCase();
      const { data: profile } = await ctx.supabase
        .from("profiles")
        .select("id, full_name, email")
        .or(`email.ilike.%${q}%,full_name.ilike.%${q}%`)
        .neq("id", ctx.userId)
        .limit(1)
        .maybeSingle();
      if (!profile) {
        return JSON.stringify({
          error: "No matching user found. They need an account first.",
        });
      }
      const { error } = await ctx.supabase.from("friendships").insert({
        user_id: ctx.userId,
        friend_id: profile.id,
        status: "pending",
      });
      if (error) return JSON.stringify({ error: error.message });
      return JSON.stringify({
        ok: true,
        friend: { id: profile.id, name: profile.full_name, email: profile.email },
      });
    },
    {
      name: "add_friend",
      description: "Send a friend request by email or name.",
      schema: z.object({ emailOrName: z.string() }),
    },
  );

  const settleUp = tool(
    async ({ friendName, amount, groupName, notes }) => {
      const { found } = await resolvePeople(ctx, [friendName]);
      const other = found.find((f) => f.id !== ctx.userId);
      if (!other) return JSON.stringify({ error: `Friend not found: ${friendName}` });

      let groupId: string | null = null;
      if (groupName) {
        const { data: memberships } = await ctx.supabase
          .from("group_members")
          .select("group_id, groups(name)")
          .eq("user_id", ctx.userId);
        const match = (memberships ?? []).find((m) => {
          const g = m.groups as unknown as { name: string } | null;
          return g?.name?.toLowerCase().includes(groupName.toLowerCase());
        });
        groupId = match?.group_id ?? null;
      }

      const { data, error } = await ctx.supabase
        .from("settlements")
        .insert({
          from_user: ctx.userId,
          to_user: other.id,
          amount: Number(amount),
          currency: "INR",
          group_id: groupId,
          notes: notes || null,
          created_by: ctx.userId,
        })
        .select("id")
        .single();
      if (error) return JSON.stringify({ error: error.message });
      await ctx.supabase.from("activities").insert({
        actor_id: ctx.userId,
        type: "settlement",
        entity_type: "settlement",
        entity_id: data.id,
        group_id: groupId,
        summary: `Paid ${other.name} ${amount}`,
      });
      return JSON.stringify({ ok: true, settlementId: data.id });
    },
    {
      name: "settle_up",
      description: "Record that the current user paid a friend to settle a balance.",
      schema: z.object({
        friendName: z.string(),
        amount: z.number().positive(),
        groupName: z.string().optional(),
        notes: z.string().optional(),
      }),
    },
  );

  const searchExpenses = tool(
    async ({ query, limit }) => {
      let q = ctx.supabase
        .from("expenses")
        .select("id, description, amount, currency, expense_date, paid_by, group_id")
        .is("deleted_at", null)
        .order("expense_date", { ascending: false })
        .limit(limit ?? 10);
      if (query) q = q.ilike("description", `%${query}%`);
      const { data, error } = await q;
      if (error) return JSON.stringify({ error: error.message });
      return JSON.stringify({ expenses: data ?? [] });
    },
    {
      name: "search_expenses",
      description: "Search recent expenses by description keyword.",
      schema: z.object({
        query: z.string().optional(),
        limit: z.number().int().min(1).max(25).optional(),
      }),
    },
  );

  return [
    listFriends,
    listGroups,
    getBalances,
    addExpense,
    createGroup,
    addFriend,
    settleUp,
    searchExpenses,
  ];
}
