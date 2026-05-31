# Anaesthetic Cover Coordinator

Next.js brain for a private anaesthetic group: WhatsApp availability (via Make), admin cover board, and matching.

## Stack

- Next.js 15 (App Router) + TypeScript
- Supabase (Postgres + Auth)
- Vercel AI SDK + Zod (availability parsing)
- Luxon (`Africa/Johannesburg`)
- Tailwind + shadcn/ui

## Setup

1. Copy `.env.example` to `.env.local` and fill in Supabase, Make webhook, `JOB_SECRET`, and AI keys.
2. Run the migration and seed in your Supabase project (SQL Editor or CLI):

   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/seed.sql`

3. Enable Supabase Auth **Email** provider; set Site URL and redirect URLs to `http://localhost:3000/auth/callback`.
4. Install and run (Node 24 — if `npm` is not on PATH, use the bundled install):

```powershell
# Optional: add Node to PATH for this session
. .\scripts\use-node.ps1

npm install
npm run dev
```

Node path used on this machine: `C:\Users\TimothySabelanga\Downloads\zvangu\node-v24.16.0-win-x64`

## Make contracts

**Inbound** — `POST /api/whatsapp/inbound`

```json
{
  "from": "+27821000001",
  "messageId": "wamid.unique",
  "type": "text",
  "text": "I'm tied up Thursday 2 to 3",
  "interactiveReplyId": null,
  "timestamp": "2026-05-31T08:00:00Z"
}
```

**Outbound** — app POSTs to `MAKE_OUTBOUND_WEBHOOK_URL`:

```json
{
  "to": "+27821000001",
  "text": "Got it — blocked Thu 14:00–15:00. Correct?",
  "buttons": [
    { "id": "confirm_availability", "label": "Yes" },
    { "id": "edit_availability", "label": "Edit" }
  ],
  "templateName": null
}
```

**Weekly prompt** — `POST /api/jobs/weekly-prompt` with header `x-job-secret: <JOB_SECRET>`.

## Demo seed

Six Pretoria doctors; open Ortho list at Netcare Pretoria East with **3** free candidates (Dlamini, van Wyk, Naidoo).

## Local API tests

```bash
curl -X POST http://localhost:3000/api/whatsapp/inbound -H "Content-Type: application/json" -d "{\"from\":\"+27821000001\",\"messageId\":\"test-1\",\"type\":\"text\",\"text\":\"Busy Friday 10am to noon\",\"interactiveReplyId\":null,\"timestamp\":\"2026-05-31T08:00:00Z\"}"

curl -X POST http://localhost:3000/api/jobs/weekly-prompt -H "x-job-secret: your-secret"
```
