const RULES: { id: string; words: string[] }[] = [
  { id: "groceries", words: ["grocery", "groceries", "kirana", "supermarket", "bigbasket", "blinkit", "zepto", "dmart", "vegetables", "veggies"] },
  { id: "food", words: ["food", "dinner", "lunch", "breakfast", "coffee", "cafe", "chai", "tea", "restaurant", "zomato", "swiggy", "pizza", "burger", "biryani", "snack", "bar", "drinks"] },
  { id: "rent", words: ["rent", "deposit", "landlord", "pg rent", "hostel"] },
  { id: "utilities", words: ["electric", "electricity", "water bill", "wifi", "internet", "broadband", "gas", "utility", "recharge", "mobile bill"] },
  { id: "transport", words: ["uber", "ola", "cab", "taxi", "auto", "metro", "bus", "petrol", "fuel", "parking", "rapido", "train"] },
  { id: "travel", words: ["flight", "airline", "hotel", "airbnb", "trip", "goa", "booking", "irctc", "vacation"] },
  { id: "entertainment", words: ["movie", "cinema", "netflix", "spotify", "concert", "game", "pvr", "inox"] },
  { id: "shopping", words: ["amazon", "flipkart", "myntra", "clothes", "shoes", "mall", "shopping"] },
  { id: "health", words: ["doctor", "medicine", "pharmacy", "hospital", "clinic", "medical", "apollo"] },
];

const IDS = new Set([
  "general",
  "food",
  "groceries",
  "rent",
  "utilities",
  "transport",
  "entertainment",
  "travel",
  "shopping",
  "health",
  "other",
]);

/** Instant guess. Returns null when the text is too vague for a keyword match. */
export function guessCategory(description: string, notes?: string | null): string | null {
  const text = `${description} ${notes ?? ""}`.toLowerCase();
  if (!text.trim()) return null;
  for (const rule of RULES) {
    if (rule.words.some((word) => text.includes(word))) return rule.id;
  }
  return null;
}

export function normalizeCategory(value: string | null | undefined): string | null {
  const id = (value ?? "").trim().toLowerCase().replace(/[^a-z]/g, "");
  return IDS.has(id) ? id : null;
}
