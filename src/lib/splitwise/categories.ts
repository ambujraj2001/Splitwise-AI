export const EXPENSE_CATEGORIES = [
  { id: "general", label: "General", emoji: "🧾" },
  { id: "food", label: "Food & drink", emoji: "🍽️" },
  { id: "groceries", label: "Groceries", emoji: "🛒" },
  { id: "rent", label: "Rent", emoji: "🏠" },
  { id: "utilities", label: "Utilities", emoji: "💡" },
  { id: "transport", label: "Transport", emoji: "🚗" },
  { id: "entertainment", label: "Entertainment", emoji: "🎬" },
  { id: "travel", label: "Travel", emoji: "✈️" },
  { id: "shopping", label: "Shopping", emoji: "🛍️" },
  { id: "health", label: "Health", emoji: "💊" },
  { id: "other", label: "Other", emoji: "📦" },
] as const;

export function categoryMeta(id: string) {
  return (
    EXPENSE_CATEGORIES.find((c) => c.id === id) ?? EXPENSE_CATEGORIES[0]
  );
}
