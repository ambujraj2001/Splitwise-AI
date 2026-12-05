import { createClient } from "@/lib/supabase/server";
import { createSplitwiseAgent } from "@/lib/ai/agent";
import {
  cleanAssistantText,
  friendlyToolLabel,
  isLikelyToolJson,
  messageType,
} from "@/lib/ai/chat-clean";

export const maxDuration = 60;

type IncomingMessage = {
  role: "user" | "assistant";
  content: string;
};

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const body = (await req.json()) as {
    message: string;
    threadId?: string;
    history?: IncomingMessage[];
  };

  const message = body.message?.trim();
  if (!message) {
    return new Response(JSON.stringify({ error: "Empty message" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  let threadId = body.threadId;
  if (!threadId) {
    const { data: thread, error } = await supabase
      .from("chat_threads")
      .insert({ user_id: user.id, title: message.slice(0, 48) })
      .select("id")
      .single();
    if (error || !thread) {
      return new Response(JSON.stringify({ error: error?.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
    threadId = thread.id;
  }

  await supabase.from("chat_messages").insert({
    thread_id: threadId,
    role: "user",
    content: message,
  });

  const agent = createSplitwiseAgent(supabase, user.id);
  const history = (body.history ?? []).slice(-8).map((m) => ({
    role: m.role,
    content: m.content,
  }));

  const encoder = new TextEncoder();
  let rawText = "";
  let sentText = "";
  let awaitingConfirm = false;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
        );
      };

      send("meta", { threadId });

      try {
        const eventStream = await agent.stream(
          {
            messages: [...history, { role: "user", content: message }],
          },
          { streamMode: "messages" },
        );

        for await (const chunk of eventStream) {
          const msg = Array.isArray(chunk) ? chunk[0] : chunk;
          const type = messageType(msg).toLowerCase();

          if (type === "tool" || type === "toolmessage") {
            const name = String(
              (msg as { name?: string })?.name ||
                (msg as { lc_kwargs?: { name?: string } })?.lc_kwargs?.name ||
                "",
            );
            const raw =
              typeof msg?.content === "string"
                ? msg.content
                : Array.isArray(msg?.content)
                  ? msg.content
                      .map((block) => {
                        if (typeof block === "string") return block;
                        if (block && typeof block === "object" && "text" in block) {
                          const text = block.text;
                          return typeof text === "string" ? text : "";
                        }
                        return "";
                      })
                      .join("")
                  : "";
            if (raw && (name === "add_expense" || raw.includes('"confirm"'))) {
              try {
                const parsed = JSON.parse(raw) as {
                  confirm?: boolean;
                  draft?: unknown;
                };
                if (parsed.confirm && parsed.draft) {
                  awaitingConfirm = true;
                  rawText = "Here's the split.";
                  sentText = rawText;
                  send("replace", { text: rawText });
                  send("confirm", { draft: parsed.draft });
                }
              } catch {
                // ignore non-json tool output
              }
            }
            continue;
          }

          if (type === "system" || type === "human" || type === "humanmessage") {
            continue;
          }

          const toolCalls = (msg as { tool_calls?: { name?: string }[] } | undefined)
            ?.tool_calls;
          if (Array.isArray(toolCalls) && toolCalls.length) {
            for (const tc of toolCalls) {
              if (!tc?.name) continue;
              send("tool", {
                name: tc.name,
                label: friendlyToolLabel(tc.name),
              });
            }
          }

          const content =
            typeof msg?.content === "string"
              ? msg.content
              : Array.isArray(msg?.content)
                ? msg.content
                    .map((c: { text?: string; type?: string } | string) => {
                      if (typeof c === "string") return c;
                      if (c?.type && c.type !== "text") return "";
                      return c.text || "";
                    })
                    .join("")
                : "";

          if (!content || isLikelyToolJson(content)) continue;

          // Only keep AI-ish messages when type is known
          if (
            type &&
            !["ai", "aimessage", "aimessagechunk", "assistant", ""].includes(
              type,
            )
          ) {
            continue;
          }

          rawText += content;
          const cleaned = cleanAssistantText(rawText);
          if (cleaned.startsWith(sentText)) {
            const delta = cleaned.slice(sentText.length);
            if (delta) {
              sentText = cleaned;
              send("token", { text: delta });
            }
          } else if (cleaned !== sentText) {
            // Cleanup removed earlier junk — resync client
            sentText = cleaned;
            send("replace", { text: cleaned });
          }
        }

        const finalText = awaitingConfirm
          ? "Here's the split."
          : cleanAssistantText(rawText) || "All set.";
        if (finalText !== sentText) {
          send("replace", { text: finalText });
        }

        await supabase.from("chat_messages").insert({
          thread_id: threadId,
          role: "assistant",
          content: finalText,
        });
        await supabase
          .from("chat_threads")
          .update({ updated_at: new Date().toISOString() })
          .eq("id", threadId);

        send("done", { threadId, content: finalText });
      } catch (err) {
        const error = err instanceof Error ? err.message : "Chat failed";
        send("error", { error });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
