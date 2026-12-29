import { Resend } from "resend";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatMoney, formatDate } from "@/lib/format";
import type { InvoiceStatus, ReminderStatus } from "@/types/database";

const DEFAULT_FROM = "DueDesk <onboarding@resend.dev>";

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

function getAppBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(
    /\/$/,
    ""
  );
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildReminderEmailContent(params: {
  body: string;
  businessName: string;
  invoiceNumber: string;
  amount: number;
  currency: string;
  dueDate: string;
  clientUrl: string;
}): { text: string; html: string } {
  const formattedAmount = formatMoney(params.amount, params.currency);
  const formattedDue = formatDate(params.dueDate);

  const text = [
    params.body.trim(),
    "",
    "---",
    `Invoice: ${params.invoiceNumber} (${formattedAmount}, due ${formattedDue})`,
    `Pay via UPI, report payment, or share a payment date: ${params.clientUrl}`,
    `Sent on behalf of ${params.businessName} via DueDesk`,
  ].join("\n");

  const bodyHtml = escapeHtml(params.body.trim()).replace(/\r?\n/g, "<br />");
  const safeClientUrl = escapeHtml(params.clientUrl);
  const safeBusiness = escapeHtml(params.businessName);
  const safeInvoiceNumber = escapeHtml(params.invoiceNumber);

  const html = `<!doctype html>
<html lang="en">
  <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; line-height: 1.6; max-width: 600px; margin: 0 auto; padding: 24px;">
    <div style="font-size: 15px; color: #0f172a;">${bodyHtml}</div>
    <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 28px 0 20px;" />
    <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px;">
      <div style="font-size: 12px; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em;">
        Invoice ${safeInvoiceNumber}
      </div>
      <div style="font-size: 16px; font-weight: 600; color: #0f172a; margin-top: 4px;">
        ${escapeHtml(formattedAmount)} · Due ${escapeHtml(formattedDue)}
      </div>
      <div style="margin-top: 14px;">
        <a href="${safeClientUrl}" style="display: inline-block; background: #0f172a; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 500; padding: 10px 18px; border-radius: 8px;">
          Pay via UPI or report payment
        </a>
      </div>
      <div style="font-size: 12px; color: #64748b; margin-top: 10px;">
        Or open: <a href="${safeClientUrl}" style="color: #334155;">${safeClientUrl}</a>
      </div>
    </div>
    <p style="font-size: 12px; color: #94a3b8; margin-top: 16px;">
      Sent on behalf of ${safeBusiness} via DueDesk. If you have already paid, click &ldquo;I&apos;ve paid&rdquo; on the link above to stop further reminders.
    </p>
  </body>
</html>`;

  return { text, html };
}

export type SendReminderResult =
  | {
      ok: true;
      reminderId: string;
      invoiceId: string;
      to: string;
      resendEmailId: string | null;
    }
  | {
      ok: false;
      skipped: boolean;
      code:
        | "resend_unconfigured"
        | "not_found"
        | "not_approved"
        | "already_sent"
        | "invoice_paid"
        | "payment_reported"
        | "before_promise_date"
        | "max_reminders_reached"
        | "concurrent_send"
        | "provider_error";
      message: string;
    };

/**
 * Shared reminder dispatcher enforcing every stop rule from context.md / problemstatement.txt:
 *  1. Reminder must be explicitly approved (never draft or cancelled).
 *  2. Reminder must not already be sent (atomic claim prevents duplicates).
 *  3. Stop if invoice is marked paid.
 *  4. Stop if client reported payment (cancels lingering unsent reminders too).
 *  5. Stop if client gave a promise date that has not passed yet.
 *  6. Stop if 3 reminders have already been sent for this invoice.
 *  7. Never mocks a send when RESEND_API_KEY is missing.
 */
export async function sendReminderById(
  reminderId: string,
  options?: { expectedUserId?: string }
): Promise<SendReminderResult> {
  if (!isResendConfigured()) {
    return {
      ok: false,
      skipped: false,
      code: "resend_unconfigured",
      message: "RESEND_API_KEY is not configured in environment variables.",
    };
  }

  const admin = createAdminClient();
  const todayISO = new Date().toISOString().slice(0, 10);

  let lookup = admin
    .from("reminders")
    .select(
      "id, invoice_id, user_id, sequence_number, subject, body, scheduled_for, status, sent_at"
    )
    .eq("id", reminderId);

  if (options?.expectedUserId) {
    lookup = lookup.eq("user_id", options.expectedUserId);
  }

  const { data: reminder, error: remError } = await lookup.maybeSingle();
  if (remError || !reminder) {
    return {
      ok: false,
      skipped: true,
      code: "not_found",
      message: "Reminder not found.",
    };
  }

  const reminderStatus = reminder.status as ReminderStatus;
  if (reminderStatus === "sent" || reminder.sent_at) {
    return {
      ok: false,
      skipped: true,
      code: "already_sent",
      message: "This reminder has already been sent.",
    };
  }

  if (reminderStatus !== "approved") {
    return {
      ok: false,
      skipped: true,
      code: "not_approved",
      message: "Only explicitly approved reminders can be sent.",
    };
  }

  if (reminder.sequence_number < 1 || reminder.sequence_number > 3) {
    return {
      ok: false,
      skipped: true,
      code: "max_reminders_reached",
      message: "At most 3 reminders are allowed per invoice.",
    };
  }

  // Fetch fresh parent invoice state to apply stop rules
  const { data: invoice, error: invError } = await admin
    .from("invoices")
    .select(
      "id, user_id, client_token, invoice_number, client_email, amount, currency, due_date, status, promise_date"
    )
    .eq("id", reminder.invoice_id)
    .eq("user_id", reminder.user_id)
    .maybeSingle();

  if (invError || !invoice) {
    return {
      ok: false,
      skipped: true,
      code: "not_found",
      message: "Parent invoice not found.",
    };
  }

  const invoiceStatus = invoice.status as InvoiceStatus;

  if (invoiceStatus === "paid") {
    await admin
      .from("reminders")
      .update({ status: "cancelled" })
      .eq("invoice_id", invoice.id)
      .in("status", ["draft", "approved"]);

    return {
      ok: false,
      skipped: true,
      code: "invoice_paid",
      message: "Stopped: invoice is already marked paid.",
    };
  }

  if (invoiceStatus === "payment_reported") {
    await admin
      .from("reminders")
      .update({ status: "cancelled" })
      .eq("invoice_id", invoice.id)
      .in("status", ["draft", "approved"]);

    return {
      ok: false,
      skipped: true,
      code: "payment_reported",
      message: "Stopped: client has already reported payment.",
    };
  }

  if (
    invoiceStatus === "promised" &&
    invoice.promise_date &&
    invoice.promise_date >= todayISO
  ) {
    return {
      ok: false,
      skipped: true,
      code: "before_promise_date",
      message: `Stopped: waiting until promised payment date (${invoice.promise_date}) passes.`,
    };
  }

  // Enforce max 3 sent reminders per invoice
  const { count: sentCount } = await admin
    .from("reminders")
    .select("id", { count: "exact", head: true })
    .eq("invoice_id", invoice.id)
    .eq("status", "sent");

  if ((sentCount ?? 0) >= 3) {
    return {
      ok: false,
      skipped: true,
      code: "max_reminders_reached",
      message: "Stopped: 3 reminders have already been sent for this invoice.",
    };
  }

  // Atomically claim the reminder so concurrent cron + manual clicks cannot double-send
  const claimTimeIso = new Date().toISOString();
  const { data: claimed, error: claimError } = await admin
    .from("reminders")
    .update({ status: "sent", sent_at: claimTimeIso })
    .eq("id", reminder.id)
    .eq("status", "approved")
    .is("sent_at", null)
    .select("id")
    .maybeSingle();

  if (claimError || !claimed) {
    return {
      ok: false,
      skipped: true,
      code: "concurrent_send",
      message: "Reminder was already claimed or status changed.",
    };
  }

  // Load sender profile details
  const { data: profile } = await admin
    .from("profiles")
    .select("business_name, reply_to_email")
    .eq("id", invoice.user_id)
    .maybeSingle();

  const businessName = profile?.business_name?.trim() || "DueDesk";
  const clientUrl = `${getAppBaseUrl()}/p/${invoice.client_token}`;
  const { text, html } = buildReminderEmailContent({
    body: reminder.body,
    businessName,
    invoiceNumber: invoice.invoice_number,
    amount: Number(invoice.amount),
    currency: invoice.currency,
    dueDate: invoice.due_date,
    clientUrl,
  });

  const resend = new Resend(process.env.RESEND_API_KEY);
  const fromAddress = process.env.RESEND_FROM_EMAIL?.trim() || DEFAULT_FROM;

  const { data: sentData, error: sendError } = await resend.emails.send({
    from: fromAddress,
    to: [invoice.client_email],
    subject: reminder.subject,
    text,
    html,
    ...(profile?.reply_to_email ? { replyTo: profile.reply_to_email } : {}),
  });

  if (sendError) {
    // Roll back claim so user can fix config/error and retry cleanly
    await admin
      .from("reminders")
      .update({ status: "approved", sent_at: null })
      .eq("id", reminder.id);

    return {
      ok: false,
      skipped: false,
      code: "provider_error",
      message: sendError.message || "Resend rejected the email request.",
    };
  }

  if (sentData?.id) {
    await admin
      .from("reminders")
      .update({ resend_email_id: sentData.id })
      .eq("id", reminder.id);
  }

  return {
    ok: true,
    reminderId: reminder.id,
    invoiceId: invoice.id,
    to: invoice.client_email,
    resendEmailId: sentData?.id ?? null,
  };
}
