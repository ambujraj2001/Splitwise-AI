"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import {
  BarChart3,
  Coffee,
  Send,
  Settings,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { ConfirmSplit } from "@/components/expenses/ConfirmSplit";
import { cleanAssistantText } from "@/lib/ai/chat-clean";
import type { ExpenseDraft } from "@/lib/splitwise/expense-draft";
import { computeShares } from "@/lib/splitwise/splits";
import { createClient } from "@/lib/supabase/client";

type Msg = {
  id: string;
  role: "user" | "assistant";
  content: string;
  status?: string;
};

const WELCOME: Msg = {
  id: "welcome",
  role: "assistant",
  content:
    "Hi! Ask me anything — balances, settle up, or add an expense in plain English.",
};

const SUGGESTIONS = [
  { text: "What do I owe overall?", icon: BarChart3 },
  { text: "Add ₹240 coffee split equally", icon: Coffee },
  { text: "Create a trip group called Goa", icon: Users },
  { text: "Who owes me money?", icon: Wallet },
];

function renderRichText(text: string) {
  // light markdown: **bold**
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    return <span key={i}>{part}</span>;
  });
}

export default function ChatPage() {
  const [messages, setMessages] = useState<Msg[]>([WELCOME]);
  const [input, setInput] = useState("");
  const [threadId, setThreadId] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [draft, setDraft] = useState<ExpenseDraft | null>(null);
  const [confirming, setConfirming] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy, status, draft]);

  async function send(text: string) {
    const content = text.trim();
    if (!content || busy) return;

    const userMsg: Msg = {
      id: crypto.randomUUID(),
      role: "user",
      content,
    };
    const assistantId = crypto.randomUUID();
    setMessages((m) => [
      ...m,
      userMsg,
      { id: assistantId, role: "assistant", content: "" },
    ]);
    setInput("");
    setBusy(true);
    setStatus(null);

    const history = [...messages, userMsg]
      .filter((m) => m.id !== "welcome" && m.content)
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: content, threadId, history }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const err = await res.text();
        setMessages((m) =>
          m.map((msg) =>
            msg.id === assistantId
              ? { ...msg, content: err || "Something went wrong." }
              : msg,
          ),
        );
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() || "";

        for (const part of parts) {
          const lines = part.split("\n");
          let event = "message";
          let data = "";
          for (const line of lines) {
            if (line.startsWith("event:")) event = line.slice(6).trim();
            if (line.startsWith("data:")) data += line.slice(5).trim();
          }
          if (!data) continue;
          try {
            const payload = JSON.parse(data) as {
              threadId?: string;
              text?: string;
              name?: string;
              label?: string;
              error?: string;
              content?: string;
              draft?: ExpenseDraft;
            };
            if (event === "meta" && payload.threadId) {
              setThreadId(payload.threadId);
            }
            if (event === "token" && payload.text) {
              setMessages((m) =>
                m.map((msg) =>
                  msg.id === assistantId
                    ? {
                        ...msg,
                        content: cleanAssistantText(msg.content + payload.text!),
                      }
                    : msg,
                ),
              );
            }
            if (event === "replace" && payload.text != null) {
              setMessages((m) =>
                m.map((msg) =>
                  msg.id === assistantId
                    ? { ...msg, content: cleanAssistantText(payload.text!) }
                    : msg,
                ),
              );
            }
            if (event === "tool") {
              setStatus(payload.label || "Working…");
            }
            if (event === "confirm" && payload.draft) {
              setDraft(payload.draft);
            }
            if (event === "done" && payload.content != null) {
              setMessages((m) =>
                m.map((msg) =>
                  msg.id === assistantId
                    ? { ...msg, content: cleanAssistantText(payload.content!) }
                    : msg,
                ),
              );
            }
            if (event === "error") {
              setMessages((m) =>
                m.map((msg) =>
                  msg.id === assistantId
                    ? {
                        ...msg,
                        content: msg.content || payload.error || "Error",
                      }
                    : msg,
                ),
              );
            }
          } catch {
            // ignore malformed chunks
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setMessages((m) =>
          m.map((msg) =>
            msg.id === assistantId
              ? { ...msg, content: msg.content || "Network error." }
              : msg,
          ),
        );
      }
    } finally {
      setBusy(false);
      setStatus(null);
    }
  }

  function reset() {
    abortRef.current?.abort();
    const id = threadId;
    setBusy(false);
    setStatus(null);
    setInput("");
    setDraft(null);
    setThreadId(undefined);
    setMessages([WELCOME]);
    if (!id) return;
    const supabase = createClient();
    void supabase.from("chat_threads").delete().eq("id", id);
  }

  async function acceptDraft() {
    if (!draft || confirming) return;
    setConfirming(true);
    try {
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = (await res.json()) as { error?: string };
      setMessages((m) => [
        ...m,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: res.ok
            ? `Saved ${draft.description} for ₹${Number(draft.amount).toFixed(2)}.`
            : data.error || "Could not save that split.",
        },
      ]);
      if (res.ok) setDraft(null);
    } catch {
      setMessages((m) => [
        ...m,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: "Could not save that split.",
        },
      ]);
    } finally {
      setConfirming(false);
    }
  }

  function declineDraft() {
    setDraft(null);
    setMessages((m) => [
      ...m,
      {
        id: crypto.randomUUID(),
        role: "assistant",
        content: "Okay, I didn't save that.",
      },
    ]);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void send(input);
  }

  const started = messages.some((m) => m.role === "user");

  return (
    <div className="split-ai">
      <header className="split-ai-header">
        <div className="split-ai-title">
          <Sparkles size={18} strokeWidth={1.75} />
          Split AI
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="split-ai-reset" onClick={reset}>
            Reset
          </button>
          <Link href="/account" className="split-ai-gear" aria-label="Account">
            <Settings size={18} strokeWidth={1.5} />
          </Link>
        </div>
      </header>

      <div className="split-ai-body">
        <div className="flex flex-col gap-3">
          {messages.map((m) => {
            if (!m.content.trim()) return null;
            if (m.id === "welcome") {
              return (
                <div key={m.id} className="split-ai-welcome">
                  <span aria-hidden>👋</span>
                  <span>{m.content}</span>
                </div>
              );
            }
            return (
              <div
                key={m.id}
                className={
                  m.role === "user" ? "chat-bubble-user" : "chat-bubble-ai"
                }
              >
                {renderRichText(m.content)}
              </div>
            );
          })}

          {busy &&
            messages.some((m) => m.role === "assistant" && !m.content.trim()) && (
              <div className="chat-bubble-ai chat-thinking" aria-label="Working">
                <span className="typing-dot" />
                <span className="typing-dot" />
                <span className="typing-dot" />
              </div>
            )}

          {busy && status && (
            <div className="px-1 text-[13px] text-[var(--sw-green-dark)]">{status}…</div>
          )}
          {draft && (
            <ConfirmSplit
              description={draft.description}
              amount={Number(draft.amount)}
              paidByName={draft.paidByName}
              category={draft.category || "general"}
              lines={computeShares(
                Number(draft.amount),
                draft.splitType,
                draft.participants,
              ).map((share) => ({
                name:
                  draft.participants.find((p) => p.userId === share.userId)?.name ||
                  "Someone",
                owed: share.owedAmount,
              }))}
              busy={confirming}
              onYes={() => void acceptDraft()}
              onNo={declineDraft}
            />
          )}
          <div ref={bottomRef} />
        </div>

        {!started && (
          <div className="split-ai-suggestions">
            {SUGGESTIONS.map((s) => {
              const Icon = s.icon;
              return (
                <button
                  key={s.text}
                  type="button"
                  className="split-ai-chip"
                  onClick={() => void send(s.text)}
                >
                  <Icon size={16} strokeWidth={1.75} />
                  <span>{s.text}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="split-ai-wave" aria-hidden />

      <form onSubmit={onSubmit} className="split-ai-composer">
        <div className="split-ai-field">
          <Sparkles size={16} strokeWidth={1.75} />
          <input
            placeholder="Ask or add an expense…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={busy}
          />
          <button
            type="submit"
            className="split-ai-send"
            disabled={busy || !input.trim()}
            aria-label="Send"
          >
            <Send size={18} />
          </button>
        </div>
      </form>
    </div>
  );
}
