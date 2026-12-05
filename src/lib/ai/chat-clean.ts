/** Strip leaked tool JSON / markdown noise from assistant text. */
export function cleanAssistantText(raw: string): string {
  let text = raw ?? "";

  // Remove fenced code blocks that look like JSON
  text = text.replace(/```(?:json)?\s*\{[\s\S]*?\}\s*```/gi, " ");

  // Remove inline JSON objects that look like tool payloads
  text = text.replace(
    /\{[^{}]{0,1200}?(?:"(?:currency|yourNet|nets|simplified|focus|ok|error|friends|groups|expenseId|settlementId|groupId|inviteCode|expenses|confirm|draft)")[^{}]{0,1200}?\}/g,
    " ",
  );

  // Collapse leftover whitespace
  text = text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n");
  text = text.replace(/[ ]{2,}/g, " ").trim();

  return text;
}

export function isLikelyToolJson(text: string): boolean {
  const t = text.trim();
  if (!t.startsWith("{") || !t.endsWith("}")) return false;
  return /"(?:currency|yourNet|ok|error|friends|groups|expenseId|expenses|settlementId|confirm|draft)"/.test(
    t,
  );
}

export function messageType(msg: unknown): string {
  if (!msg || typeof msg !== "object") return "";
  const m = msg as {
    getType?: () => string;
    _getType?: () => string;
    type?: string;
    role?: string;
  };
  if (typeof m.getType === "function") return m.getType();
  if (typeof m._getType === "function") return m._getType();
  if (m.type) return m.type;
  if (m.role) return m.role;
  return "";
}

export function friendlyToolLabel(name: string): string {
  const map: Record<string, string> = {
    list_friends: "Looking up friends",
    list_groups: "Looking up groups",
    get_balances: "Checking balances",
    add_expense: "Preparing split",
    create_group: "Creating group",
    add_friend: "Sending friend request",
    settle_up: "Recording payment",
    search_expenses: "Searching expenses",
  };
  return map[name] || "Working";
}
