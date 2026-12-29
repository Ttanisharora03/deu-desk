"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  createAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import { isValidClientToken } from "@/lib/client-token";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function redirectBack(
  token: string,
  kind: "notice" | "error",
  message: string
): never {
  redirect(`/p/${encodeURIComponent(token)}?${kind}=${encodeURIComponent(message)}`);
}

async function lookupInvoiceByToken(token: string) {
  if (!isValidClientToken(token) || !isSupabaseAdminConfigured()) {
    return null;
  }

  const admin = createAdminClient();
  const { data: invoice } = await admin
    .from("invoices")
    .select("id, user_id, status")
    .eq("client_token", token.trim())
    .maybeSingle();

  if (!invoice) return null;
  return { admin, invoice };
}

export async function reportPayment(token: string, formData: FormData) {
  const note = String(formData.get("payment_note") ?? "").trim().slice(0, 500);
  const found = await lookupInvoiceByToken(token);

  if (!found) {
    redirectBack(token, "error", "This invoice link is invalid or expired.");
  }

  const { admin, invoice } = found;

  if (invoice.status === "paid") {
    redirectBack(token, "notice", "This invoice has already been confirmed paid.");
  }

  const nowIso = new Date().toISOString();

  const { error: invError } = await admin
    .from("invoices")
    .update({
      status: "payment_reported",
      payment_reported_at: nowIso,
      payment_note: note || null,
    })
    .eq("id", invoice.id)
    .eq("user_id", invoice.user_id);

  if (invError) {
    redirectBack(token, "error", "Could not record your payment report. Please try again.");
  }

  // Immediately stop all further reminders for this invoice.
  await admin
    .from("reminders")
    .update({ status: "cancelled" })
    .eq("invoice_id", invoice.id)
    .eq("user_id", invoice.user_id)
    .in("status", ["draft", "approved"]);

  await admin.from("client_events").insert({
    invoice_id: invoice.id,
    event_type: "payment_reported",
    payload: {
      note: note || null,
      reported_at: nowIso,
    },
  });

  revalidatePath(`/p/${token}`);
  revalidatePath("/dashboard");
  revalidatePath(`/invoices/${invoice.id}`);
  redirectBack(
    token,
    "notice",
    "Thank you! Reminders have been stopped and the sender will confirm receipt shortly."
  );
}

export async function submitPromiseDate(token: string, formData: FormData) {
  const promiseDate = String(formData.get("promise_date") ?? "").trim();
  const note = String(formData.get("promise_note") ?? "").trim().slice(0, 500);

  if (!DATE_REGEX.test(promiseDate)) {
    redirectBack(token, "error", "Please pick a valid payment date.");
  }

  // Allow a 1-day UTC buffer so clients in timezones behind UTC can select their local "today".
  const yesterdayUtcISO = new Date(Date.now() - 86_400_000)
    .toISOString()
    .slice(0, 10);
  if (promiseDate < yesterdayUtcISO) {
    redirectBack(token, "error", "Please choose today or a future date.");
  }

  const found = await lookupInvoiceByToken(token);
  if (!found) {
    redirectBack(token, "error", "This invoice link is invalid or expired.");
  }

  const { admin, invoice } = found;

  if (invoice.status === "paid" || invoice.status === "payment_reported") {
    redirectBack(
      token,
      "notice",
      "Payment is already recorded for this invoice."
    );
  }

  const { error: invError } = await admin
    .from("invoices")
    .update({
      status: "promised",
      promise_date: promiseDate,
    })
    .eq("id", invoice.id)
    .eq("user_id", invoice.user_id);

  if (invError) {
    redirectBack(token, "error", "Could not save your date. Please try again.");
  }

  // Pause approved reminders scheduled on or before the promised date so no
  // awkward email goes out before the date the client committed to.
  await admin
    .from("reminders")
    .update({ status: "draft", approved_at: null })
    .eq("invoice_id", invoice.id)
    .eq("user_id", invoice.user_id)
    .eq("status", "approved")
    .lte("scheduled_for", promiseDate);

  await admin.from("client_events").insert({
    invoice_id: invoice.id,
    event_type: "promise_date",
    payload: {
      promise_date: promiseDate,
      note: note || null,
    },
  });

  revalidatePath(`/p/${token}`);
  revalidatePath("/dashboard");
  revalidatePath(`/invoices/${invoice.id}`);
  redirectBack(
    token,
    "notice",
    `Thanks! We recorded your planned payment date (${promiseDate}) and paused earlier reminders for review.`
  );
}
