# DueDesk

**DueDesk** is an invoice follow-up assistant where **your own Claude** reads an invoice and writes up to three polite reminder drafts over **MCP**, while DueDesk stores them privately per user, requires your explicit approval before sending, dispatches scheduled reminders via **Resend**, and stops automatically when a client reports payment.

- **Live App:** https://deu-desk.vercel.app/
- **MCP Endpoint:** `https://deu-desk.vercel.app/api/mcp`
- **No AI inside the app:** Zero AI SDKs or AI API keys live in DueDesk.
- **Free, no-card stack:** Next.js (App Router) + Supabase (Free + RLS) + Resend (Free) + Vercel (Hobby + daily cron).

---

## Core Features

1. **Per-User Auth & Isolation (`/login`, `/dashboard`)**
   - Supabase email/password authentication with Postgres Row Level Security (`(SELECT auth.uid()) = user_id`) on every table.
   - Idempotent **Load sample data** button and inline status updates + one-click **Confirm paid**.
2. **Invoice & Reminder Review (`/invoices/new`, `/invoices/[id]`)**
   - Edit invoice details, edit each reminder's subject, body, and scheduled date, **Approve all drafts** in one click, or **Send now via Resend**.
   - Editing an approved reminder without clicking **Save & approve** reverts it to `draft` so unreviewed text is never sent.
3. **Private Client Payment Page (`/p/[token]`)**
   - Unindexed (`noindex`), 256-bit random token URL with a mobile `upi://pay?...` deep link, scannable UPI QR code, **"I've paid"** (immediately cancels unsent reminders), and **"I'll pay on a specific date"** (pauses earlier approved reminders for review).
4. **Remote MCP Server (`/api/mcp`)**
   - Stateless Streamable HTTP MCP endpoint protected per user via SHA-256 hashed `Bearer dd_live_...` secret keys managed in `/settings`.
   - Tools: `add_invoice`, `list_invoices`, `update_reminder`, `mark_paid`.
5. **Daily Reminder Job (`/api/cron/send-reminders`)**
   - Vercel Cron (`0 9 * * *` UTC in `vercel.json`) secured with `Authorization: Bearer ${CRON_SECRET}`.
   - Enforces all stop rules before sending: approved-only, max 3 reminders, stops on `paid`, `payment_reported`, or active `promise_date`, and atomically prevents duplicate sends.

---

## Connect Claude Desktop via MCP

1. Sign in at https://deu-desk.vercel.app/login and open **Settings / MCP** (`/settings`).
2. Click **Generate secret key** and copy the one-time `dd_live_...` key.
3. Add this to your `claude_desktop_config.json` (uses the free `mcp-remote` bridge) and restart Claude Desktop:

```json
{
  "mcpServers": {
    "duedesk": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://deu-desk.vercel.app/api/mcp",
        "--header",
        "Authorization: Bearer YOUR_SECRET_KEY"
      ]
    }
  }
}
```

4. Ask Claude to create an invoice with 3 polite reminder drafts, then review and approve them in `/dashboard`.

---

## Local Setup & Deployment

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` (or edit `.env`) with your free-tier keys:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only)
   - `NEXT_PUBLIC_APP_URL`
   - `RESEND_API_KEY` and `RESEND_FROM_EMAIL` (`DueDesk <onboarding@resend.dev>` works on Resend's free sandbox tier for sending to your own verified Resend email)
   - `CRON_SECRET`
3. Run [`supabase/migrations/0001_initial_schema.sql`](supabase/migrations/0001_initial_schema.sql) in the Supabase SQL Editor.
4. Start locally:
   ```bash
   npm run dev
   ```
