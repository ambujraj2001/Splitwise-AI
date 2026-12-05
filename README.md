# Splitwise AI

A mobile-first Splitwise clone built with **Next.js 16**, **Supabase**, and **LangChain Deep Agents** (DeepSeek Flash).

## Features

- Friends, groups, expenses (equal / exact / shares / percent)
- Balances with debt simplification + settle up
- Activity feed, comments, account settings
- Fast AI chat that can query balances and add expenses/groups via tools
- PWA install (Add to Home Screen / Install app)

## Setup

1. Copy env values into `.env.local` (already created locally).
2. Schema is in `supabase/migrations/001_init.sql` (applied to your project).
3. Run:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Defaults

- Currency: **INR (₹)**
- Avatars: 10 unique logo styles, auto-assigned by name (no duplicates in a group of ≤10)

## Admin

Open [/admin](http://localhost:3000/admin) and sign in with password `admin2026` to reset any user’s password.

## AI

- Model: `deepseek-flash` via `@langchain/deepseek`
- Orchestration: `deepagents` with filesystem/subagent tools disabled for speed
- Endpoint: `POST /api/chat` (SSE streaming — tool JSON is hidden from the UI)

Use the AI sparingly in testing — each message costs API credits.
