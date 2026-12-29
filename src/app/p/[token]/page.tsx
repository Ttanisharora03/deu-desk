import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import {
  createAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import { isValidClientToken } from "@/lib/client-token";
import {
  buildUpiLink,
  daysFromTodayISO,
  formatDate,
  formatMoney,
  INVOICE_STATUS_META,
} from "@/lib/format";
import { CopyButton } from "@/components/copy-button";
import { SubmitButton } from "@/components/submit-button";
import { reportPayment, submitPromiseDate } from "@/app/p/[token]/actions";
import type { InvoiceStatus } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Invoice Payment — DueDesk",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

interface ClientInvoicePageProps {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ notice?: string; error?: string }>;
}

export default async function ClientInvoicePage({
  params,
  searchParams,
}: ClientInvoicePageProps) {
  const { token } = await params;
  const query = await searchParams;

  if (!isValidClientToken(token)) {
    notFound();
  }

  if (!isSupabaseAdminConfigured()) {
    return (
      <main className="mx-auto max-w-lg px-6 py-16">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950">
          <h1 className="text-base font-semibold">Configuration Required</h1>
          <p className="mt-2">
            Add <code>SUPABASE_SERVICE_ROLE_KEY</code> to <code>.env</code> to
            enable public client invoice links.
          </p>
        </div>
      </main>
    );
  }

  const admin = createAdminClient();

  // Select only public-safe invoice fields; never expose internal id/user_id/client_email.
  const { data: invoice, error: invoiceError } = await admin
    .from("invoices")
    .select(
      "user_id, invoice_number, client_name, amount, currency, due_date, upi_id, notes, status, promise_date, payment_reported_at, payment_note, paid_at"
    )
    .eq("client_token", token.trim())
    .maybeSingle();

  if (invoiceError) {
    return (
      <main className="mx-auto max-w-lg px-6 py-16">
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-900">
          <h1 className="text-base font-semibold">Unable to load invoice</h1>
          <p className="mt-2">{invoiceError.message}</p>
        </div>
      </main>
    );
  }

  if (!invoice) {
    notFound();
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("business_name")
    .eq("id", invoice.user_id)
    .maybeSingle();

  const businessName = profile?.business_name?.trim() || "DueDesk Invoice";
  const status = invoice.status as InvoiceStatus;
  const statusMeta =
    INVOICE_STATUS_META[status] ?? INVOICE_STATUS_META.draft;
  const isClosed = status === "paid" || status === "payment_reported";

  const upiLink = buildUpiLink({
    upiId: invoice.upi_id,
    payeeName: businessName,
    amount: invoice.amount,
    currency: invoice.currency,
    invoiceNumber: invoice.invoice_number,
  });

  const qrDataUrl =
    upiLink && !isClosed
      ? await QRCode.toDataURL(upiLink, {
          width: 200,
          margin: 1,
          color: { dark: "#0f172a", light: "#ffffff" },
        })
      : null;

  const reportPaymentAction = reportPayment.bind(null, token);
  const promiseDateAction = submitPromiseDate.bind(null, token);

  return (
    <main className="mx-auto min-h-screen max-w-2xl px-5 py-10">
      <div className="mb-6 flex items-center justify-between text-xs text-slate-500">
        <span className="font-semibold tracking-tight text-slate-800">
          {businessName}
        </span>
        <span>Private invoice link</span>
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

      {/* Invoice summary card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Invoice {invoice.invoice_number}
            </div>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-900">
              {formatMoney(invoice.amount, invoice.currency)}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Billed to <span className="font-medium">{invoice.client_name}</span>{" "}
              · Due {formatDate(invoice.due_date)}
            </p>
          </div>
          <span
            className={`inline-flex rounded-full border px-3 py-1 text-xs font-medium ${statusMeta.className}`}
          >
            {statusMeta.label}
          </span>
        </div>

        {invoice.notes && (
          <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-700">
            {invoice.notes}
          </div>
        )}

        {status === "paid" && (
          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-100 p-4 text-sm text-slate-800">
            <strong>Payment confirmed</strong> on {formatDate(invoice.paid_at)}.
            Thank you! No further action is needed.
          </div>
        )}

        {status === "payment_reported" && (
          <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
            <strong>Payment reported</strong> on{" "}
            {formatDate(invoice.payment_reported_at)}. Automated reminders have
            been stopped and {businessName} will confirm receipt shortly.
            {invoice.payment_note && (
              <div className="mt-1 text-xs text-emerald-900">
                Reference: {invoice.payment_note}
              </div>
            )}
          </div>
        )}

        {status === "promised" && invoice.promise_date && (
          <div className="mt-5 rounded-xl border border-purple-200 bg-purple-50 p-4 text-sm text-purple-950">
            <strong>Planned payment date recorded:</strong>{" "}
            {formatDate(invoice.promise_date)}. You can still pay anytime below
            or update the date.
          </div>
        )}
      </section>

      {/* UPI payment card */}
      {!isClosed && upiLink && (
        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-base font-semibold text-slate-900">
            Pay with UPI
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Opens directly in GPay, PhonePe, Paytm, or BHIM on mobile — or scan
            the QR code from your phone.
          </p>

          <div className="mt-5 flex flex-col items-center gap-5 sm:flex-row sm:items-start">
            {qrDataUrl && (
              <div className="shrink-0 rounded-xl border border-slate-200 bg-white p-2.5">
                <Image
                  src={qrDataUrl}
                  alt={`UPI QR code for ${invoice.invoice_number}`}
                  width={180}
                  height={180}
                  unoptimized
                />
              </div>
            )}

            <div className="w-full space-y-3">
              <a
                href={upiLink}
                className="flex w-full items-center justify-center rounded-xl bg-slate-900 px-5 py-3 text-sm font-medium text-white transition hover:bg-slate-800"
              >
                Pay {formatMoney(invoice.amount, invoice.currency)} via UPI app
              </a>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    UPI ID
                  </div>
                  <div className="truncate font-mono text-sm text-slate-900">
                    {invoice.upi_id}
                  </div>
                </div>
                <CopyButton value={invoice.upi_id ?? ""} label="Copy UPI ID" />
              </div>

              <p className="text-xs text-slate-500">
                After paying in your UPI app, click{" "}
                <strong>I&apos;ve paid</strong> below so reminders stop right
                away.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Client actions: "I've paid" and "I'll pay on [date]" */}
      {!isClosed && (
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <section className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-semibold text-slate-900">
              I&apos;ve paid
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Stops all further reminders immediately. {businessName} will
              confirm receipt in their bank/UPI app.
            </p>
            <form action={reportPaymentAction} className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="payment_note"
                  className="block text-xs font-medium text-slate-600"
                >
                  UPI ref / note (optional)
                </label>
                <input
                  id="payment_note"
                  name="payment_note"
                  type="text"
                  maxLength={500}
                  placeholder="e.g. GPay ref 436198204112"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-700"
                />
              </div>
              <SubmitButton
                pendingText="Recording..."
                className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-emerald-700"
              >
                I&apos;ve paid
              </SubmitButton>
            </form>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-semibold text-slate-900">
              I&apos;ll pay on a specific date
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Let {businessName} know when to expect payment so you don&apos;t
              get unnecessary nudges before then.
            </p>
            <form action={promiseDateAction} className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="promise_date"
                  className="block text-xs font-medium text-slate-600"
                >
                  Planned payment date
                </label>
                <input
                  id="promise_date"
                  name="promise_date"
                  type="date"
                  required
                  min={daysFromTodayISO(0)}
                  defaultValue={invoice.promise_date || daysFromTodayISO(3)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label
                  htmlFor="promise_note"
                  className="block text-xs font-medium text-slate-600"
                >
                  Note (optional)
                </label>
                <input
                  id="promise_note"
                  name="promise_note"
                  type="text"
                  maxLength={500}
                  placeholder="e.g. Processing with Friday payout"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                />
              </div>
              <SubmitButton
                pendingText="Saving..."
                className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 transition hover:bg-slate-50"
              >
                Save payment date
              </SubmitButton>
            </form>
          </section>
        </div>
      )}

      <footer className="mt-8 text-center text-xs text-slate-400">
        Powered by DueDesk · No automatic payment verification; the sender
        confirms money received.
      </footer>
    </main>
  );
}
