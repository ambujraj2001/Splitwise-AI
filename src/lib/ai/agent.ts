import { ChatDeepSeek } from "@langchain/deepseek";
import {
  createDeepAgent,
  createHarnessProfile,
  registerHarnessProfile,
} from "deepagents";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSplitwiseTools } from "@/lib/ai/tools";

let profileRegistered = false;

function ensureProfile() {
  if (profileRegistered) return;
  registerHarnessProfile(
    "deepseek",
    createHarnessProfile({
      generalPurposeSubagent: { enabled: false },
      excludedTools: [
        "ls",
        "read_file",
        "write_file",
        "edit_file",
        "glob",
        "grep",
        "execute",
        "task",
        "write_todos",
      ],
      systemPromptSuffix:
        "Be extremely concise. Prefer calling tools immediately. Never invent balances — always use tools.",
    }),
  );
  registerHarnessProfile(
    "deepseek:deepseek-flash",
    createHarnessProfile({
      generalPurposeSubagent: { enabled: false },
      excludedTools: [
        "ls",
        "read_file",
        "write_file",
        "edit_file",
        "glob",
        "grep",
        "execute",
        "task",
        "write_todos",
      ],
    }),
  );
  profileRegistered = true;
}

const SYSTEM = `You are Splitwise AI — a fast assistant inside a Splitwise clone.
You help users manage shared expenses, friends, groups, balances, and settlements.

Rules:
- Use tools for any data read or write. Do not invent amounts.
- Keep replies short (1-3 sentences) unless the user asks for detail.
- After a change that is already saved, confirm what you did with clear numbers in ₹. An expense is not saved until the user taps Yes.
- Names like "me", "I", "myself" mean the current user.
- Default currency is INR. Always pass currency "INR" and write amounts with the ₹ symbol, like ₹600.00.
- Split types: equal (default), exact (each person's rupee amount, must sum to the total), shares (relative counts), percent (must sum to 100).
- When the user gives amounts, percents, or shares, set splitType and splits as [{name, value}]. For equal, omit splits.
- When the user wants to add or split an expense, call add_expense in that same turn. Never ask who to include.
- If they do not name people, omit participantNames. The tool splits equally with them and all their friends, then a Yes/No card shows the details.
- add_expense does not save. After you call it, say only "Here's the split." The card has Yes and No. Never say the expense was added.
- If the user does not name a category, choose one from food, groceries, rent, utilities, transport, entertainment, travel, shopping, health, other, general using the description and notes, and pass it as category.
- NEVER paste raw JSON, tool output, or code fences in your reply. Speak like a helpful person.
- Format money as ₹1,234.00 style.`;

export function createSplitwiseAgent(supabase: SupabaseClient, userId: string) {
  ensureProfile();

  const model = new ChatDeepSeek({
    model: process.env.DEEPSEEK_MODEL || "deepseek-flash",
    apiKey: process.env.DEEPSEEK_API_KEY,
    temperature: 0.2,
    maxTokens: 800,
    streaming: true,
  });

  const tools = createSplitwiseTools({ supabase, userId });

  return createDeepAgent({
    model,
    tools,
    systemPrompt: SYSTEM,
    name: "splitwise-ai",
  });
}
