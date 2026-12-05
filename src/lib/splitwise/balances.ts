import { roundMoney } from "@/lib/utils";
import type { BalanceEdge } from "@/types/database";

export type LedgerEntry = {
  paidBy: string;
  currency: string;
  shares: { userId: string; owedAmount: number }[];
};

export type SettlementEntry = {
  fromUser: string;
  toUser: string;
  amount: number;
  currency: string;
};

/** Net balance of each user relative to others. Positive = others owe them. */
export function computeNetBalances(
  expenses: LedgerEntry[],
  settlements: SettlementEntry[],
  currency = "INR",
): Record<string, number> {
  const nets: Record<string, number> = {};
  const bump = (id: string, delta: number) => {
    nets[id] = roundMoney((nets[id] ?? 0) + delta);
  };

  for (const e of expenses) {
    if (e.currency !== currency) continue;
    for (const s of e.shares) {
      if (s.userId === e.paidBy) continue;
      bump(e.paidBy, s.owedAmount);
      bump(s.userId, -s.owedAmount);
    }
  }

  for (const s of settlements) {
    if (s.currency !== currency) continue;
    bump(s.fromUser, s.amount);
    bump(s.toUser, -s.amount);
  }

  return nets;
}

/** Pairwise balances before simplification. Positive amount means `to` owes `from`. */
export function computePairwise(
  expenses: LedgerEntry[],
  settlements: SettlementEntry[],
  currency = "INR",
): BalanceEdge[] {
  const map = new Map<string, number>();
  const key = (a: string, b: string) => [a, b].sort().join(":");

  const add = (from: string, to: string, amount: number) => {
    if (amount <= 0 || from === to) return;
    const k = key(from, to);
    const sorted = [from, to].sort();
    const signed = from === sorted[0] ? amount : -amount;
    map.set(k, roundMoney((map.get(k) ?? 0) + signed));
  };

  for (const e of expenses) {
    if (e.currency !== currency) continue;
    for (const s of e.shares) {
      if (s.userId === e.paidBy) continue;
      add(e.paidBy, s.userId, s.owedAmount);
    }
  }

  for (const s of settlements) {
    if (s.currency !== currency) continue;
    // settlement: from pays to → reduces what from owes to
    add(s.toUser, s.fromUser, s.amount);
  }

  const edges: BalanceEdge[] = [];
  for (const [k, signed] of map) {
    if (Math.abs(signed) < 0.005) continue;
    const [a, b] = k.split(":");
    if (signed > 0) {
      edges.push({ from: a, to: b, amount: roundMoney(signed), currency });
    } else {
      edges.push({ from: b, to: a, amount: roundMoney(-signed), currency });
    }
  }
  return edges;
}

/** Greedy debt simplification. */
export function simplifyDebts(
  nets: Record<string, number>,
  currency = "INR",
): BalanceEdge[] {
  const debtors: { id: string; amount: number }[] = [];
  const creditors: { id: string; amount: number }[] = [];

  for (const [id, amount] of Object.entries(nets)) {
    if (amount < -0.004) debtors.push({ id, amount: -amount });
    else if (amount > 0.004) creditors.push({ id, amount });
  }

  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const edges: BalanceEdge[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = roundMoney(Math.min(debtors[i].amount, creditors[j].amount));
    if (pay > 0) {
      edges.push({
        from: creditors[j].id,
        to: debtors[i].id,
        amount: pay,
        currency,
      });
    }
    debtors[i].amount = roundMoney(debtors[i].amount - pay);
    creditors[j].amount = roundMoney(creditors[j].amount - pay);
    if (debtors[i].amount < 0.005) i += 1;
    if (creditors[j].amount < 0.005) j += 1;
  }
  return edges;
}

export function balanceWithUser(
  edges: BalanceEdge[],
  me: string,
  other: string,
): number {
  let total = 0;
  for (const e of edges) {
    if (e.from === me && e.to === other) total += e.amount;
    if (e.from === other && e.to === me) total -= e.amount;
  }
  return roundMoney(total);
}
