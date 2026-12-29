"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getSampleInvoices } from "@/lib/sample-data";
import { generateClientToken } from "@/lib/client-token";
import { isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { sendReminderById } from "@/lib/reminders/send";
import { resolveAppBaseUrl } from "@/lib/app-url";
import type { InvoiceStatus } from "@/types/database";

const VALID_INVOICE_STATUSES: InvoiceStatus[] = [
  "draft",
  "scheduled",
  "promised",
  "payment_reported",
  "paid",
];

async function requireUser() {
  if (!isSupabaseConfigured()) {
    redirect("/login?error=Configure+Supabase+environment+variables+first");
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return { supabase, user };
}

function redirectWithNotice(
  path: string,
  kind: "notice" | "error",
  message: string
): never {
  const sep = path.includes("?") ? "&" : "?";
  redirect(`${path}${sep}${kind}=${encodeURIComponent(message)}`);
}

export async function loadSampleData() {
  const { supabase, user } = await requireUser();
  const samples = getSampleInvoices();

  const { data: existingRows, error: fetchError } = await supabase
    .from("invoices")
    .select("id, invoice_number, reminders(id)")
    .eq("user_id", user.id)
    .in(
      "invoice_number",
      samples.map((s) => s.invoice_number)
    );

  if (fetchError) {
    redirectWithNotice(
      "/dashboard",
      "error",
      `Failed to check existing invoices: ${fetchError.message}`
    );
  }

  const existingByNumber = new Map(
    (existingRows ?? []).map((row) => [
      row.invoice_number as string,
      {
        id: row.id as string,
        reminderCount: Array.isArray(row.reminders) ? row.reminders.length : 0,
      },
    ])
  );

  let insertedCount = 0;
  let repairedCount = 0;

  for (const sample of samples) {
    const existing = existingByNumber.get(sample.invoice_number);

    const reminderPayloadFor = (invoiceId: string) =>
      sample.reminders.map((r) => ({
        invoice_id: invoiceId,
        user_id: user.id,
        sequence_number: r.sequence_number,
        subject: r.subject,
        body: r.body,
        scheduled_for: r.scheduled_for,
        status: r.status,
        approved_at: r.approved_at ?? null,
        sent_at: r.sent_at ?? null,
      }));

    if (existing) {
      // Repair any previously partial sample invoice that has 0 reminders
      if (existing.reminderCount === 0 && sample.reminders.length > 0) {
        const { error: repairErr } = await supabase
          .from("reminders")
          .insert(reminderPayloadFor(existing.id));
        if (repairErr) {
          redirectWithNotice("/dashboard", "error", repairErr.message);
        }
        repairedCount += 1;
      }
      continue;
    }

    const { data: invoice, error: insertError } = await supabase
      .from("invoices")
      .insert({
        user_id: user.id,
        invoice_number: sample.invoice_number,
        client_name: sample.client_name,
        client_email: sample.client_email,
        amount: sample.amount,
        currency: sample.currency,
        due_date: sample.due_date,
        upi_id: sample.upi_id,
        notes: sample.notes,
        status: sample.status,
        promise_date: sample.promise_date ?? null,
        payment_reported_at: sample.payment_reported_at ?? null,
        payment_note: sample.payment_note ?? null,
      })
      .select("id")
      .single();

    if (insertError || !invoice) {
      redirectWithNotice(
        "/dashboard",
        "error",
        insertError?.message ?? "Failed to insert sample invoice"
      );
    }

    const { error: remError } = await supabase
      .from("reminders")
      .insert(reminderPayloadFor(invoice.id));

    if (remError) {
      // Avoid leaving an orphaned sample invoice with missing reminders
      await supabase
        .from("invoices")
        .delete()
        .eq("id", invoice.id)
        .eq("user_id", user.id);
      redirectWithNotice("/dashboard", "error", remError.message);
    }

    insertedCount += 1;
  }

  revalidatePath("/dashboard");

  if (insertedCount === 0 && repairedCount === 0) {
    redirectWithNotice(
      "/dashboard",
      "notice",
      "All 4 sample invoices are already loaded for this account."
    );
  }

  if (insertedCount === 0 && repairedCount > 0) {
    redirectWithNotice(
      "/dashboard",
      "notice",
      `Restored missing reminders for ${repairedCount} sample ${repairedCount === 1 ? "invoice" : "invoices"}.`
    );
  }

  redirectWithNotice(
    "/dashboard",
    "notice",
    `Loaded ${insertedCount} sample ${insertedCount === 1 ? "invoice" : "invoices"} with reminder drafts.`
  );
}

export async function createInvoice(formData: FormData) {
  const { supabase, user } = await requireUser();

  const invoiceNumber = String(formData.get("invoice_number") ?? "").trim();
  const clientName = String(formData.get("client_name") ?? "").trim();
  const clientEmail = String(formData.get("client_email") ?? "").trim();
  const amountRaw = Number(formData.get("amount"));
  const currency =
    String(formData.get("currency") ?? "INR")
      .trim()
      .toUpperCase() || "INR";
  const dueDate = String(formData.get("due_date") ?? "").trim();
  const upiId = String(formData.get("upi_id") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;

  if (
    !invoiceNumber ||
    !clientName ||
    !clientEmail ||
    !dueDate ||
    !Number.isFinite(amountRaw) ||
    amountRaw < 0
  ) {
    redirectWithNotice(
      "/invoices/new",
      "error",
      "Please fill in invoice number, client name, email, valid amount, and due date."
    );
  }

  const { data: invoice, error } = await supabase
    .from("invoices")
    .insert({
      user_id: user.id,
      invoice_number: invoiceNumber,
      client_name: clientName,
      client_email: clientEmail,
      amount: amountRaw,
      currency,
      due_date: dueDate,
      upi_id: upiId,
      notes,
      status: "draft",
    })
    .select("id")
    .single();

  if (error || !invoice) {
    redirectWithNotice(
      "/invoices/new",
      "error",
      error?.message ?? "Failed to create invoice."
    );
  }

  // Optional manually-written starter reminders (max 3, all saved as drafts)
  const draftsToInsert: {
    invoice_id: string;
    user_id: string;
    sequence_number: 1 | 2 | 3;
    subject: string;
    body: string;
    scheduled_for: string;
    status: "draft";
  }[] = [];

  for (const seq of [1, 2, 3] as const) {
    const subject = String(formData.get(`reminder_${seq}_subject`) ?? "").trim();
    const body = String(formData.get(`reminder_${seq}_body`) ?? "").trim();
    const scheduledFor = String(
      formData.get(`reminder_${seq}_date`) ?? ""
    ).trim();

    if (subject && body && scheduledFor) {
      draftsToInsert.push({
        invoice_id: invoice.id,
        user_id: user.id,
        sequence_number: seq,
        subject,
        body,
        scheduled_for: scheduledFor,
        status: "draft",
      });
    }
  }

  if (draftsToInsert.length > 0) {
    const { error: remError } = await supabase
      .from("reminders")
      .insert(draftsToInsert);
    if (remError) {
      redirectWithNotice(
        `/invoices/${invoice.id}`,
        "error",
        `Invoice saved, but reminders failed: ${remError.message}`
      );
    }
  }

  revalidatePath("/dashboard");
  redirectWithNotice(
    `/invoices/${invoice.id}`,
    "notice",
    "Invoice created as draft."
  );
}

export async function updateInvoice(invoiceId: string, formData: FormData) {
  const { supabase, user } = await requireUser();

  const invoiceNumber = String(formData.get("invoice_number") ?? "").trim();
  const clientName = String(formData.get("client_name") ?? "").trim();
  const clientEmail = String(formData.get("client_email") ?? "").trim();
  const amountRaw = Number(formData.get("amount"));
  const currency =
    String(formData.get("currency") ?? "INR")
      .trim()
      .toUpperCase() || "INR";
  const dueDate = String(formData.get("due_date") ?? "").trim();
  const upiId = String(formData.get("upi_id") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;

  if (
    !invoiceNumber ||
    !clientName ||
    !clientEmail ||
    !dueDate ||
    !Number.isFinite(amountRaw) ||
    amountRaw < 0
  ) {
    redirectWithNotice(
      `/invoices/${invoiceId}`,
      "error",
      "Invoice number, client details, valid amount, and due date are required."
    );
  }

  const { error } = await supabase
    .from("invoices")
    .update({
      invoice_number: invoiceNumber,
      client_name: clientName,
      client_email: clientEmail,
      amount: amountRaw,
      currency,
      due_date: dueDate,
      upi_id: upiId,
      notes,
    })
    .eq("id", invoiceId)
    .eq("user_id", user.id);

  if (error) {
    redirectWithNotice(`/invoices/${invoiceId}`, "error", error.message);
  }

  revalidatePath("/dashboard");
  revalidatePath(`/invoices/${invoiceId}`);
  redirectWithNotice(`/invoices/${invoiceId}`, "notice", "Invoice updated.");
}

export async function deleteInvoice(invoiceId: string) {
  const { supabase, user } = await requireUser();

  const { error } = await supabase
    .from("invoices")
    .delete()
    .eq("id", invoiceId)
    .eq("user_id", user.id);

  if (error) {
    redirectWithNotice(`/invoices/${invoiceId}`, "error", error.message);
  }

  revalidatePath("/dashboard");
  redirectWithNotice("/dashboard", "notice", "Invoice deleted.");
}

export async function markInvoicePaid(invoiceId: string) {
  const { supabase, user } = await requireUser();
  const nowIso = new Date().toISOString();

  const { error: invError } = await supabase
    .from("invoices")
    .update({ status: "paid", paid_at: nowIso })
    .eq("id", invoiceId)
    .eq("user_id", user.id);

  if (invError) {
    redirectWithNotice(`/invoices/${invoiceId}`, "error", invError.message);
  }

  // Stop any unsent reminders immediately
  const { error: remError } = await supabase
    .from("reminders")
    .update({ status: "cancelled" })
    .eq("invoice_id", invoiceId)
    .eq("user_id", user.id)
    .in("status", ["draft", "approved"]);

  if (remError) {
    redirectWithNotice(`/invoices/${invoiceId}`, "error", remError.message);
  }

  revalidatePath("/dashboard");
  revalidatePath(`/invoices/${invoiceId}`);
  redirectWithNotice(
    `/invoices/${invoiceId}`,
    "notice",
    "Invoice marked paid. All unsent reminders were cancelled."
  );
}

export async function confirmPaymentFromDashboard(invoiceId: string) {
  const { supabase, user } = await requireUser();
  const nowIso = new Date().toISOString();

  const { error: invError } = await supabase
    .from("invoices")
    .update({ status: "paid", paid_at: nowIso })
    .eq("id", invoiceId)
    .eq("user_id", user.id);

  if (invError) {
    redirectWithNotice("/dashboard", "error", invError.message);
  }

  const { error: remError } = await supabase
    .from("reminders")
    .update({ status: "cancelled" })
    .eq("invoice_id", invoiceId)
    .eq("user_id", user.id)
    .in("status", ["draft", "approved"]);

  if (remError) {
    redirectWithNotice("/dashboard", "error", remError.message);
  }

  revalidatePath("/dashboard");
  revalidatePath(`/invoices/${invoiceId}`);
  redirectWithNotice(
    "/dashboard",
    "notice",
    "Payment confirmed! Invoice marked paid and all unsent reminders cancelled."
  );
}

export async function updateInvoiceStatus(
  invoiceId: string,
  formData: FormData
) {
  const { supabase, user } = await requireUser();
  const nextStatus = String(formData.get("status") ?? "").trim() as InvoiceStatus;
  const returnTo = String(formData.get("return_to") ?? "/dashboard");
  const safeReturnTo =
    returnTo.startsWith("/") && !returnTo.startsWith("//")
      ? returnTo
      : "/dashboard";

  if (!VALID_INVOICE_STATUSES.includes(nextStatus)) {
    redirectWithNotice(safeReturnTo, "error", "Invalid invoice status.");
  }

  const nowIso = new Date().toISOString();
  const patch: Record<string, unknown> = { status: nextStatus };

  if (nextStatus === "paid") {
    patch.paid_at = nowIso;
  } else if (nextStatus === "payment_reported") {
    patch.paid_at = null;
    patch.payment_reported_at = nowIso;
  } else {
    patch.paid_at = null;
    patch.payment_reported_at = null;
  }

  const { error: invError } = await supabase
    .from("invoices")
    .update(patch)
    .eq("id", invoiceId)
    .eq("user_id", user.id);

  if (invError) {
    redirectWithNotice(safeReturnTo, "error", invError.message);
  }

  // Stop rules: paid or payment_reported immediately cancel unsent reminders
  if (nextStatus === "paid" || nextStatus === "payment_reported") {
    await supabase
      .from("reminders")
      .update({ status: "cancelled" })
      .eq("invoice_id", invoiceId)
      .eq("user_id", user.id)
      .in("status", ["draft", "approved"]);
  }

  revalidatePath("/dashboard");
  revalidatePath(`/invoices/${invoiceId}`);
  redirectWithNotice(
    safeReturnTo,
    "notice",
    nextStatus === "paid" || nextStatus === "payment_reported"
      ? `Status updated to ${nextStatus.replace("_", " ")} and unsent reminders stopped.`
      : `Status updated to ${nextStatus.replace("_", " ")}.`
  );
}

export async function saveReminder(
  invoiceId: string,
  reminderId: string,
  formData: FormData
) {
  const { supabase, user } = await requireUser();

  const intent = String(formData.get("intent") ?? "save_draft");
  const approveAfterSave = intent === "save_and_approve";

  const subject = String(formData.get("subject") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const scheduledFor = String(formData.get("scheduled_for") ?? "").trim();

  if (!subject || !body || !scheduledFor) {
    redirectWithNotice(
      `/invoices/${invoiceId}`,
      "error",
      "Reminder subject, message body, and scheduled date are required."
    );
  }

  // Fetch invoice & current reminder status to protect invariants
  const { data: invoice } = await supabase
    .from("invoices")
    .select("id, status")
    .eq("id", invoiceId)
    .eq("user_id", user.id)
    .single();

  if (!invoice) {
    redirectWithNotice("/dashboard", "error", "Invoice not found.");
  }

  const { data: reminder } = await supabase
    .from("reminders")
    .select("id, status")
    .eq("id", reminderId)
    .eq("invoice_id", invoiceId)
    .eq("user_id", user.id)
    .single();

  if (!reminder) {
    redirectWithNotice(`/invoices/${invoiceId}`, "error", "Reminder not found.");
  }

  if (reminder.status === "sent") {
    redirectWithNotice(
      `/invoices/${invoiceId}`,
      "error",
      "Sent reminders cannot be edited."
    );
  }

  if (
    approveAfterSave &&
    (invoice.status === "paid" || invoice.status === "payment_reported")
  ) {
    redirectWithNotice(
      `/invoices/${invoiceId}`,
      "error",
      "Cannot approve reminders while payment is reported or invoice is paid."
    );
  }

  const updateFields = approveAfterSave
    ? {
        subject,
        body,
        scheduled_for: scheduledFor,
        status: "approved" as const,
        approved_at: new Date().toISOString(),
      }
    : {
        subject,
        body,
        scheduled_for: scheduledFor,
        // Editing without explicit approval always resets back to draft
        status: "draft" as const,
        approved_at: null,
      };

  const { error: remError } = await supabase
    .from("reminders")
    .update(updateFields)
    .eq("id", reminderId)
    .eq("invoice_id", invoiceId)
    .eq("user_id", user.id);

  if (remError) {
    redirectWithNotice(`/invoices/${invoiceId}`, "error", remError.message);
  }

  if (approveAfterSave && invoice.status === "draft") {
    await supabase
      .from("invoices")
      .update({ status: "scheduled" })
      .eq("id", invoiceId)
      .eq("user_id", user.id);
  }

  revalidatePath("/dashboard");
  revalidatePath(`/invoices/${invoiceId}`);
  redirectWithNotice(
    `/invoices/${invoiceId}`,
    "notice",
    approveAfterSave
      ? "Reminder saved and approved."
      : "Reminder saved as draft. Approve it when ready to schedule."
  );
}

export async function addReminderDraft(invoiceId: string, formData: FormData) {
  const { supabase, user } = await requireUser();

  const subject = String(formData.get("subject") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const scheduledFor = String(formData.get("scheduled_for") ?? "").trim();

  if (!subject || !body || !scheduledFor) {
    redirectWithNotice(
      `/invoices/${invoiceId}`,
      "error",
      "Subject, message body, and scheduled date are required to add a reminder."
    );
  }

  const { data: invoice } = await supabase
    .from("invoices")
    .select("id, status")
    .eq("id", invoiceId)
    .eq("user_id", user.id)
    .single();

  if (!invoice) {
    redirectWithNotice("/dashboard", "error", "Invoice not found.");
  }

  if (invoice.status === "paid" || invoice.status === "payment_reported") {
    redirectWithNotice(
      `/invoices/${invoiceId}`,
      "error",
      "Cannot add reminders to a paid or payment-reported invoice."
    );
  }

  const { data: existingReminders } = await supabase
    .from("reminders")
    .select("sequence_number")
    .eq("invoice_id", invoiceId)
    .eq("user_id", user.id);

  const used = new Set(
    (existingReminders ?? []).map((r) => Number(r.sequence_number))
  );
  const nextSeq = ([1, 2, 3] as const).find((n) => !used.has(n));

  if (!nextSeq) {
    redirectWithNotice(
      `/invoices/${invoiceId}`,
      "error",
      "At most 3 reminders are allowed per invoice."
    );
  }

  const { error } = await supabase.from("reminders").insert({
    invoice_id: invoiceId,
    user_id: user.id,
    sequence_number: nextSeq,
    subject,
    body,
    scheduled_for: scheduledFor,
    status: "draft",
  });

  if (error) {
    redirectWithNotice(`/invoices/${invoiceId}`, "error", error.message);
  }

  revalidatePath("/dashboard");
  revalidatePath(`/invoices/${invoiceId}`);
  redirectWithNotice(
    `/invoices/${invoiceId}`,
    "notice",
    `Added reminder #${nextSeq} as draft.`
  );
}

export async function approveAllDrafts(invoiceId: string) {
  const { supabase, user } = await requireUser();

  const { data: invoice } = await supabase
    .from("invoices")
    .select("id, status")
    .eq("id", invoiceId)
    .eq("user_id", user.id)
    .single();

  if (!invoice) {
    redirectWithNotice("/dashboard", "error", "Invoice not found.");
  }

  if (invoice.status === "paid" || invoice.status === "payment_reported") {
    redirectWithNotice(
      `/invoices/${invoiceId}`,
      "error",
      "Cannot approve reminders while payment is reported or invoice is paid."
    );
  }

  const { data: updated, error } = await supabase
    .from("reminders")
    .update({
      status: "approved",
      approved_at: new Date().toISOString(),
    })
    .eq("invoice_id", invoiceId)
    .eq("user_id", user.id)
    .eq("status", "draft")
    .select("id");

  if (error) {
    redirectWithNotice(`/invoices/${invoiceId}`, "error", error.message);
  }

  const count = updated?.length ?? 0;

  if (count > 0 && invoice.status === "draft") {
    await supabase
      .from("invoices")
      .update({ status: "scheduled" })
      .eq("id", invoiceId)
      .eq("user_id", user.id);
  }

  revalidatePath("/dashboard");
  revalidatePath(`/invoices/${invoiceId}`);
  redirectWithNotice(
    `/invoices/${invoiceId}`,
    "notice",
    count > 0
      ? `Approved ${count} ${count === 1 ? "reminder" : "reminders"}.`
      : "No draft reminders to approve."
  );
}

export async function cancelReminder(invoiceId: string, reminderId: string) {
  const { supabase, user } = await requireUser();

  const { error } = await supabase
    .from("reminders")
    .update({ status: "cancelled" })
    .eq("id", reminderId)
    .eq("invoice_id", invoiceId)
    .eq("user_id", user.id)
    .in("status", ["draft", "approved"]);

  if (error) {
    redirectWithNotice(`/invoices/${invoiceId}`, "error", error.message);
  }

  revalidatePath("/dashboard");
  revalidatePath(`/invoices/${invoiceId}`);
  redirectWithNotice(`/invoices/${invoiceId}`, "notice", "Reminder cancelled.");
}

export async function restoreReminderAsDraft(
  invoiceId: string,
  reminderId: string
) {
  const { supabase, user } = await requireUser();

  const { data: invoice } = await supabase
    .from("invoices")
    .select("id, status")
    .eq("id", invoiceId)
    .eq("user_id", user.id)
    .single();

  if (!invoice) {
    redirectWithNotice("/dashboard", "error", "Invoice not found.");
  }

  if (invoice.status === "paid" || invoice.status === "payment_reported") {
    redirectWithNotice(
      `/invoices/${invoiceId}`,
      "error",
      "Cannot restore reminders while payment is reported or invoice is paid."
    );
  }

  const { error } = await supabase
    .from("reminders")
    .update({ status: "draft", approved_at: null })
    .eq("id", reminderId)
    .eq("invoice_id", invoiceId)
    .eq("user_id", user.id)
    .eq("status", "cancelled");

  if (error) {
    redirectWithNotice(`/invoices/${invoiceId}`, "error", error.message);
  }

  revalidatePath("/dashboard");
  revalidatePath(`/invoices/${invoiceId}`);
  redirectWithNotice(
    `/invoices/${invoiceId}`,
    "notice",
    "Reminder restored as draft. Review and approve to schedule it."
  );
}

export async function regenerateClientLink(invoiceId: string) {
  const { supabase, user } = await requireUser();
  const nextToken = generateClientToken();

  const { error } = await supabase
    .from("invoices")
    .update({ client_token: nextToken })
    .eq("id", invoiceId)
    .eq("user_id", user.id);

  if (error) {
    redirectWithNotice(`/invoices/${invoiceId}`, "error", error.message);
  }

  revalidatePath(`/invoices/${invoiceId}`);
  redirectWithNotice(
    `/invoices/${invoiceId}`,
    "notice",
    "Generated a new private client link. Previous link is now invalid."
  );
}

export async function sendReminderNow(invoiceId: string, reminderId: string) {
  const { supabase, user } = await requireUser();

  if (!isSupabaseAdminConfigured()) {
    redirectWithNotice(
      `/invoices/${invoiceId}`,
      "error",
      "Missing SUPABASE_SERVICE_ROLE_KEY in .env."
    );
  }

  // Confirm ownership with the user's RLS session before delegating to the shared sender
  const { data: owned } = await supabase
    .from("reminders")
    .select("id")
    .eq("id", reminderId)
    .eq("invoice_id", invoiceId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!owned) {
    redirectWithNotice(`/invoices/${invoiceId}`, "error", "Reminder not found.");
  }

  const result = await sendReminderById(reminderId, {
    expectedUserId: user.id,
    baseUrl: resolveAppBaseUrl(await headers()),
  });

  revalidatePath("/dashboard");
  revalidatePath(`/invoices/${invoiceId}`);

  if (!result.ok) {
    redirectWithNotice(`/invoices/${invoiceId}`, "error", result.message);
  }

  redirectWithNotice(
    `/invoices/${invoiceId}`,
    "notice",
    `Reminder sent to ${result.to}.`
  );
}
