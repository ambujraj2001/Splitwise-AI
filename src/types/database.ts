export type Profile = {
  id: string;
  email: string | null;
  full_name: string;
  avatar_url: string | null;
  default_currency: string;
  created_at: string;
  updated_at: string;
};

export type Friendship = {
  id: string;
  user_id: string;
  friend_id: string;
  status: "pending" | "accepted" | "blocked";
  created_at: string;
};

export type GroupType = "home" | "trip" | "couple" | "other";

export type Group = {
  id: string;
  name: string;
  type: GroupType;
  simplify_debts: boolean;
  avatar_url: string | null;
  invite_code: string;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type GroupMember = {
  group_id: string;
  user_id: string;
  role: "owner" | "member";
  joined_at: string;
};

export type SplitType = "equal" | "exact" | "shares" | "percent";

export type Expense = {
  id: string;
  group_id: string | null;
  description: string;
  amount: number;
  currency: string;
  category: string;
  paid_by: string;
  split_type: SplitType;
  expense_date: string;
  notes: string | null;
  receipt_url: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type ExpenseShare = {
  id: string;
  expense_id: string;
  user_id: string;
  owed_amount: number;
  share_value: number;
};

export type Settlement = {
  id: string;
  group_id: string | null;
  from_user: string;
  to_user: string;
  amount: number;
  currency: string;
  notes: string | null;
  created_by: string;
  created_at: string;
};

export type Activity = {
  id: string;
  actor_id: string;
  type: string;
  entity_type: string | null;
  entity_id: string | null;
  group_id: string | null;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
};

export type BalanceEdge = {
  from: string;
  to: string;
  amount: number;
  currency: string;
};
