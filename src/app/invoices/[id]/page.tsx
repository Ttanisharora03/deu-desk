import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { resolveAppBaseUrl } from "@/lib/app-url";
import { AppHeader } from "@/components/app-header";
import { ReminderCard } from "@/components/reminder-card";
import { DeleteInvoiceButton } from "@/components/delete-invoice-button";
import { CopyButton } from "@/components/copy-button";
import { SubmitButton } from "@/components/submit-button";
import {
  addReminderDraft,
  approveAllDrafts,
  markInvoicePaid,
  regenerateClientLink,
  updateInvoice,
  updateInvoiceStatus,
} from "@/app/invoices/actions";
import {
  buildUpiLink,
  daysFromTodayISO,
  formatDate,
  formatMoney,
  INVOICE_STATUS_META,
} from "@/lib/format";
import type { Invoice, Reminder } from "@/types/database";

export const dynamic = "force-dynamic";

interface InvoiceDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; error?: string }>;
}

export default async function InvoiceDetailPage({
  params,
  searchParams,
}: InvoiceDetailPageProps) {
  const { id } = await params;
  const query = await searchParams;

  if (!isSupabaseConfigured()) {
    redirect("/dashboard");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: invoiceData, error: invoiceError } = await supabase
    .from("invoices")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (invoiceError && invoiceError.code !== "22P02") {
    return (
      <div className="min-h-screen bg-slate-50">
        <AppHeader userEmail={user.email ?? ""} />
        <main className="mx-auto max-w-3xl px-6 py-12">
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-900">
            <h1 className="text-base font-semibold">Could not load invoice</h1>
            <p className="mt-2">{invoiceError.message}</p>
            <Link
              href="/dashboard"
              className="mt-4 inline-block font-medium underline"
            >
              ← Back to dashboard
            </Link>
          </div>
        </main>
      </div>
    );
  }

  if (!invoiceData) {
    notFound();
  }

  const invoice = invoiceData as Invoice;

  const [
    { data: reminderData, error: reminderError },
    { data: profile },
    { data: clientEvents, error: eventsError },
  ] = await Promise.all([
    supabase
      .from("reminders")
      .select("*")
      .eq("invoice_id", invoice.id)
      .eq("user_id", user.id)
      .order("sequence_number", { ascending: true }),
    supabase
      .from("profiles")
      .select("business_name")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("client_events")
      .select("id, event_type, payload, created_at")
      .eq("invoice_id", invoice.id)
      .order("created_at", { ascending: false }),
  ]);

  const reminders = (reminderData ?? []) as Reminder[];

  const appBaseUrl = resolveAppBaseUrl(await headers());
  const clientPageUrl = `${appBaseUrl}/p/${invoice.client_token}`;

  const statusMeta =
    INVOICE_STATUS_META[invoice.status] ?? INVOICE_STATUS_META.draft;
  const isStopped =
    invoice.status === "paid" || invoice.status === "payment_reported";
  const draftCount = reminders.filter((r) => r.status === "draft").length;
  const canAddSlot = reminders.length < 3 && !isStopped;
  const nextSlotNumber = ([1, 2, 3] as const).find(
    (n) => !reminders.some((r) => r.sequence_number === n)
  );

  const upiLink = buildUpiLink({
    upiId: invoice.upi_id,
    payeeName: profile?.business_name || user.email,
    amount: invoice.amount,
    currency: invoice.currency,
    invoiceNumber: invoice.invoice_number,
  });

  const updateAction = updateInvoice.bind(null, invoice.id);
  const approveAllAction = approveAllDrafts.bind(null, invoice.id);
  const markPaidAction = markInvoicePaid.bind(null, invoice.id);
  const updateStatusAction = updateInvoiceStatus.bind(null, invoice.id);
  const addReminderAction = addReminderDraft.bind(null, invoice.id);
  const regenerateLinkAction = regenerateClientLink.bind(null, invoice.id);

  return (
    <div className="min-h-screen bg-slate-50">
      <AppHeader userEmail={user.email ?? ""} />

      <main className="mx-auto max-w-5xl px-6 py-8">
        <div className="mb-4">
          <a
            href="/dashboard"
            className="text-sm font-medium text-slate-600 transition hover:text-slate-900"
          >
            ← Back to dashboard
          </a>
        </div>

        {query.notice && (
          <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            {query.notice}
          </div>
        )}
        {query.error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {query.error}
          </div>
        )}
        {reminderError && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            Failed to load reminders: {reminderError.message}
          </div>
        )}
        {eventsError && (
          <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Could not load client activity log: {eventsError.message}
          </div>
        )}

        {/* Top header */}
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                {invoice.invoice_number}
              </h1>
              <span
                className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusMeta.className}`}
              >
                {statusMeta.label}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              {invoice.client_name} ·{" "}
              <span className="font-semibold text-slate-900">
                {formatMoney(invoice.amount, invoice.currency)}
              </span>{" "}
              · Due {formatDate(invoice.due_date)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <form action={updateStatusAction} className="flex items-center gap-1.5">
              <input
                type="hidden"
                name="return_to"
                value={`/invoices/${invoice.id}`}
              />
              <select
                key={`${invoice.id}-${invoice.status}`}
                name="status"
                aria-label="Invoice status"
                defaultValue={invoice.status}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 outline-none focus:border-slate-900"
              >
                <option value="draft">Draft</option>
                <option value="scheduled">Scheduled</option>
                <option value="promised">Promise date</option>
                <option value="payment_reported">Payment reported</option>
                <option value="paid">Paid</option>
              </select>
              <SubmitButton
                pendingText="Saving..."
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Set status
              </SubmitButton>
            </form>
            {draftCount > 0 && !isStopped && (
              <form action={approveAllAction}>
                <SubmitButton
                  pendingText="Approving..."
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
                >
                  Approve all {draftCount}{" "}
                  {draftCount === 1 ? "draft" : "drafts"}
                </SubmitButton>
              </form>
            )}
            {invoice.status !== "paid" && (
              <form action={markPaidAction}>
                <SubmitButton
                  pendingText="Confirming..."
                  className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                    invoice.status === "payment_reported"
                      ? "bg-emerald-600 text-white hover:bg-emerald-700"
                      : "border border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                  }`}
                >
                  Confirm payment & mark paid
                </SubmitButton>
              </form>
            )}
          </div>
        </div>

        {/* Client response / status banner */}
        {invoice.status === "payment_reported" && (
          <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
            <div className="font-semibold">
              Client reported payment on{" "}
              {formatDate(invoice.payment_reported_at)}
            </div>
            <p className="mt-1 text-emerald-900">
              {invoice.payment_note || "No reference note provided."} Further
              reminders are stopped. Verify the funds in your bank or UPI app
              before clicking <strong>Confirm payment & mark paid</strong>.
            </p>
          </div>
        )}

        {invoice.status === "promised" && invoice.promise_date && (
          <div className="mb-6 rounded-2xl border border-purple-200 bg-purple-50 p-4 text-sm text-purple-950">
            <div className="font-semibold">
              Client promised payment by {formatDate(invoice.promise_date)}
            </div>
            <p className="mt-1 text-purple-900">
              Review reminder dates below so follow-ups stay polite and aligned
              with that commitment.
            </p>
          </div>
        )}

        {invoice.status === "paid" && (
          <div className="mb-6 rounded-2xl border border-slate-200 bg-slate-100 p-4 text-sm text-slate-800">
            <div className="font-semibold">
              Marked paid on {formatDate(invoice.paid_at)}
            </div>
            <p className="mt-1">
              All unsent reminders have been cancelled and no further emails
              will be scheduled.
            </p>
          </div>
        )}

        {/* Client payment link card */}
        <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Private client payment link (256-bit unguessable token)
              </div>
              <code className="mt-1 block truncate rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-800">
                {clientPageUrl}
              </code>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <CopyButton
                value={clientPageUrl}
                label="Copy link"
                className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-slate-800"
              />
              <Link
                href={`/p/${invoice.client_token}`}
                target="_blank"
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Open page ↗
              </Link>
              <form action={regenerateLinkAction}>
                <button
                  type="submit"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                >
                  Regenerate
                </button>
              </form>
            </div>
          </div>

          {clientEvents && clientEvents.length > 0 && (
            <div className="mt-4 border-t border-slate-100 pt-3">
              <div className="mb-2 text-xs font-semibold text-slate-600">
                Client activity
              </div>
              <ul className="space-y-1.5 text-xs text-slate-600">
                {clientEvents.map((ev) => {
                  const payload = (ev.payload ?? {}) as {
                    promise_date?: string;
                    note?: string | null;
                  };
                  return (
                    <li
                      key={ev.id}
                      className="flex flex-wrap items-center justify-between gap-2"
                    >
                      <span>
                        {ev.event_type === "payment_reported" ? (
                          <strong className="text-emerald-700">
                            Reported payment
                          </strong>
                        ) : (
                          <strong className="text-purple-700">
                            Promised date: {formatDate(payload.promise_date ?? null)}
                          </strong>
                        )}
                        {payload.note ? ` — "${payload.note}"` : ""}
                      </span>
                      <span className="text-slate-400">
                        {formatDate(ev.created_at)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>

        {/* Invoice details editor */}
        <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Invoice details
              </h2>
              <p className="text-xs text-slate-500">
                Update client email, amount, due date, or UPI ID used on the
                client payment page.
              </p>
            </div>
            <DeleteInvoiceButton
              invoiceId={invoice.id}
              invoiceNumber={invoice.invoice_number}
            />
          </div>

          <form action={updateAction} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="invoice_number"
                  className="block text-xs font-medium text-slate-600"
                >
                  Invoice number
                </label>
                <input
                  id="invoice_number"
                  name="invoice_number"
                  type="text"
                  required
                  defaultValue={invoice.invoice_number}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label
                  htmlFor="amount"
                  className="block text-xs font-medium text-slate-600"
                >
                  Amount
                </label>
                <input
                  id="amount"
                  name="amount"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  defaultValue={invoice.amount}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="currency"
                    className="block text-xs font-medium text-slate-600"
                  >
                    Currency
                  </label>
                  <input
                    id="currency"
                    name="currency"
                    type="text"
                    required
                    defaultValue={invoice.currency}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase text-slate-900 outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label
                    htmlFor="due_date"
                    className="block text-xs font-medium text-slate-600"
                  >
                    Due date
                  </label>
                  <input
                    id="due_date"
                    name="due_date"
                    type="date"
                    required
                    defaultValue={invoice.due_date}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                  />
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="client_name"
                  className="block text-xs font-medium text-slate-600"
                >
                  Client name
                </label>
                <input
                  id="client_name"
                  name="client_name"
                  type="text"
                  required
                  defaultValue={invoice.client_name}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label
                  htmlFor="client_email"
                  className="block text-xs font-medium text-slate-600"
                >
                  Client email
                </label>
                <input
                  id="client_email"
                  name="client_email"
                  type="email"
                  required
                  defaultValue={invoice.client_email}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label
                  htmlFor="upi_id"
                  className="block text-xs font-medium text-slate-600"
                >
                  UPI ID (for client link)
                </label>
                <input
                  id="upi_id"
                  name="upi_id"
                  type="text"
                  placeholder="yourname@upi"
                  defaultValue={invoice.upi_id ?? ""}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="notes"
                className="block text-xs font-medium text-slate-600"
              >
                Internal / invoice notes
              </label>
              <input
                id="notes"
                name="notes"
                type="text"
                defaultValue={invoice.notes ?? ""}
                placeholder="Optional project description or line-item summary"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
              >
                Save invoice details
              </button>
              {upiLink && (
                <code className="max-w-full truncate rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-600">
                  {upiLink}
                </code>
              )}
            </div>
          </form>
        </section>

        {/* Reminders review & approval */}
        <section>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Reminder schedule ({reminders.length} / 3)
              </h2>
              <p className="text-xs text-slate-500">
                At most 3 polite reminders per invoice. Nothing is sent until
                approved, and edits you make here are the exact text received.
              </p>
            </div>
            {draftCount > 0 && !isStopped && (
              <form action={approveAllAction}>
                <button
                  type="submit"
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-800 transition hover:bg-slate-50"
                >
                  Approve all {draftCount} drafts
                </button>
              </form>
            )}
          </div>

          <div className="space-y-4">
            {reminders.map((reminder) => (
              <ReminderCard
                key={reminder.id}
                invoiceId={invoice.id}
                invoiceStatus={invoice.status}
                invoicePromiseDate={invoice.promise_date}
                reminder={reminder}
              />
            ))}

            {reminders.length === 0 && (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
                No reminder drafts yet for this invoice. Add one below (or
                connect Claude via MCP in the next step).
              </div>
            )}

            {canAddSlot && nextSlotNumber && (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-5">
                <h3 className="mb-3 text-sm font-semibold text-slate-900">
                  + Add reminder #{nextSlotNumber} of 3 (saved as draft)
                </h3>
                <form action={addReminderAction} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <input
                        name="subject"
                        type="text"
                        required
                        placeholder={`Polite reminder: Invoice ${invoice.invoice_number}`}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                      />
                    </div>
                    <div>
                      <input
                        name="scheduled_for"
                        type="date"
                        required
                        defaultValue={daysFromTodayISO(nextSlotNumber * 3)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                      />
                    </div>
                  </div>
                  <textarea
                    name="body"
                    rows={3}
                    required
                    placeholder="Write a polite follow-up message..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                  />
                  <button
                    type="submit"
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 transition hover:bg-slate-50"
                  >
                    Add draft reminder #{nextSlotNumber}
                  </button>
                </form>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
