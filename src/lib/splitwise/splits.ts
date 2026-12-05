import { roundMoney } from "@/lib/utils";
import type { SplitType } from "@/types/database";

export type SplitInput = {
  userId: string;
  value?: number;
};

export function computeShares(
  total: number,
  splitType: SplitType,
  participants: SplitInput[],
): { userId: string; owedAmount: number; shareValue: number }[] {
  if (participants.length === 0) return [];

  if (splitType === "equal") {
    const base = roundMoney(total / participants.length);
    let allocated = 0;
    return participants.map((p, i) => {
      const owed =
        i === participants.length - 1
          ? roundMoney(total - allocated)
          : base;
      allocated = roundMoney(allocated + owed);
      return { userId: p.userId, owedAmount: owed, shareValue: 1 };
    });
  }

  if (splitType === "exact") {
    return participants.map((p) => ({
      userId: p.userId,
      owedAmount: roundMoney(p.value ?? 0),
      shareValue: roundMoney(p.value ?? 0),
    }));
  }

  if (splitType === "percent") {
    const sum = participants.reduce((s, p) => s + (p.value ?? 0), 0);
    let allocated = 0;
    return participants.map((p, i) => {
      const pct = p.value ?? 0;
      const owed =
        i === participants.length - 1
          ? roundMoney(total - allocated)
          : roundMoney((total * pct) / (sum || 100));
      allocated = roundMoney(allocated + owed);
      return { userId: p.userId, owedAmount: owed, shareValue: pct };
    });
  }

  // shares
  const sum = participants.reduce((s, p) => s + (p.value ?? 1), 0) || 1;
  let allocated = 0;
  return participants.map((p, i) => {
    const share = p.value ?? 1;
    const owed =
      i === participants.length - 1
        ? roundMoney(total - allocated)
        : roundMoney((total * share) / sum);
    allocated = roundMoney(allocated + owed);
    return { userId: p.userId, owedAmount: owed, shareValue: share };
  });
}
