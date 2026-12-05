import type { SplitType } from "@/types/database";

export type DraftPerson = {
  userId: string;
  name: string;
  value?: number;
};

export type ExpenseDraft = {
  description: string;
  amount: number;
  currency?: string;
  category?: string;
  notes?: string | null;
  paidBy: string;
  paidByName: string;
  splitType: SplitType;
  groupId?: string | null;
  participants: DraftPerson[];
};
