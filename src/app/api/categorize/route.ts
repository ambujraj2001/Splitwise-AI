import { guessCategory, normalizeCategory } from "@/lib/splitwise/categorize";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json()) as { description?: string; notes?: string };
  const description = (body.description ?? "").trim();
  const notes = (body.notes ?? "").trim();
  if (!description) {
    return Response.json({ category: "general" });
  }

  const local = guessCategory(description, notes);
  if (local) {
    return Response.json({ category: local, source: "local" });
  }

  const key = process.env.DEEPSEEK_API_KEY;
  if (!key) {
    return Response.json({ category: "general", source: "fallback" });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1200);

  try {
    const res = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.DEEPSEEK_MODEL || "deepseek-flash",
        temperature: 0,
        max_tokens: 8,
        messages: [
          {
            role: "system",
            content:
              "Pick one category id only: food, groceries, rent, utilities, transport, entertainment, travel, shopping, health, other, general. Reply with the id and nothing else.",
          },
          {
            role: "user",
            content: notes ? `${description}\n${notes}` : description,
          },
        ],
      }),
    });
    if (!res.ok) {
      return Response.json({ category: "general", source: "fallback" });
    }
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const category =
      normalizeCategory(data.choices?.[0]?.message?.content) ?? "general";
    return Response.json({ category, source: "ai" });
  } catch {
    return Response.json({ category: "general", source: "fallback" });
  } finally {
    clearTimeout(timer);
  }
}
