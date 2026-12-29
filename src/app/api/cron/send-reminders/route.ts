import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import {
  createAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import {
  isResendConfigured,
  sendReminderById,
} from "@/lib/reminders/send";
import { resolveAppBaseUrl } from "@/lib/app-url";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAuthorizedCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;

  const authHeader = request.headers.get("authorization");
  if (!authHeader) return false;

  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  const provided = match?.[1]?.trim();
  if (!provided) return false;

  const expectedBuf = Buffer.from(secret, "utf8");
  const actualBuf = Buffer.from(provided, "utf8");
  if (expectedBuf.length !== actualBuf.length) return false;

  return timingSafeEqual(expectedBuf, actualBuf);
}

async function runDailyReminderJob(request: Request): Promise<Response> {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Missing SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_URL." },
      { status: 500 }
    );
  }

  if (!isResendConfigured()) {
    return NextResponse.json(
      { error: "Missing RESEND_API_KEY." },
      { status: 500 }
    );
  }

  const admin = createAdminClient();
  const todayISO = new Date().toISOString().slice(0, 10);

  // Pull only explicitly approved, unsent reminders due on or before today.
  // Parent invoice stop rules are strictly re-verified inside sendReminderById().
  const { data: dueReminders, error } = await admin
    .from("reminders")
    .select("id")
    .eq("status", "approved")
    .is("sent_at", null)
    .lte("scheduled_for", todayISO)
    .order("scheduled_for", { ascending: true })
    .limit(100);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  const results: {
    reminderId: string;
    outcome: "sent" | "skipped" | "failed";
    reason?: string;
  }[] = [];

  const baseUrl = resolveAppBaseUrl(request.headers);

  for (const row of dueReminders ?? []) {
    const res = await sendReminderById(row.id as string, { baseUrl });
    if (res.ok) {
      sent += 1;
      results.push({ reminderId: row.id as string, outcome: "sent" });
    } else if (res.skipped) {
      skipped += 1;
      results.push({
        reminderId: row.id as string,
        outcome: "skipped",
        reason: res.code,
      });
    } else {
      failed += 1;
      results.push({
        reminderId: row.id as string,
        outcome: "failed",
        reason: res.message,
      });
    }
  }

  return NextResponse.json({
    today: todayISO,
    checked: (dueReminders ?? []).length,
    sent,
    skipped,
    failed,
    results,
  });
}

// Vercel Cron invokes GET requests.
export async function GET(request: Request) {
  return runDailyReminderJob(request);
}

// Allow manual POST trigger with Authorization: Bearer <CRON_SECRET>.
export async function POST(request: Request) {
  return runDailyReminderJob(request);
}
