import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { AppHeader } from "@/components/app-header";
import { SubmitButton } from "@/components/submit-button";
import {
  confirmPaymentFromDashboard,
  loadSampleData,
  updateInvoiceStatus,
} from "@/app/invoices/actions";
import {
  formatDate,
  formatMoney,
  INVOICE_STATUS_META,
  REMINDER_STATUS_META,
} from "@/lib/format";
import type { InvoiceStatus, ReminderStatus } from "@/types/database";

export const dynamic = "force-dynamic";

interface DashboardReminderRow {
  id: string;
  sequence_number: number;
  status: ReminderStatus;
  scheduled_for: string;
}

interface DashboardInvoiceRow {
  id: string;
  invoice_number: string;
  client_name: string;
  client_email: string;
  amount: number;
  currency: string;
  due_date: string;
  status: InvoiceStatus;
  promise_date: string | null;
  reminders: DashboardReminderRow[];
}

type FilterKey = "all" | "needs_approval" | "scheduled" | "responded" | "paid";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "All" },
  { key: "needs_approval", label: "Needs approval" },
  { key: "scheduled", label: "Scheduled" },
  { key: "responded", label: "Client responded" },
  { key: "paid", label: "Paid" },
];

const STATUS_OPTIONS: { value: InvoiceStatus; label: string }[] = [
  { value: "draft", label: "Draft" },
  { value: "scheduled", label: "Scheduled" },
  { value: "promised", label: "Promise date" },
  { value: "payment_reported", label: "Payment reported" },
  { value: "paid", label: "Paid" },
];

interface DashboardPageProps {
  searchParams: Promise<{
    filter?: string;
    notice?: string;
    error?: string;
  }>;
}

function formatOutstandingTotals(invoices: DashboardInvoiceRow[]): string {
  const unpaid = invoices.filter((inv) => inv.status !== "paid");
  if (unpaid.length === 0) return formatMoney(0, "INR");

  const totals = new Map<string, number>();
  for (const inv of unpaid) {
    const cur = (inv.currency || "INR").toUpperCase();
    totals.set(cur, (totals.get(cur) ?? 0) + Number(inv.amount));
  }

  return Array.from(totals.entries())
    .map(([cur, amt]) => formatMoney(amt, cur))
    .join(" · ");
}

export default async function DashboardPage({
  searchParams,
}: DashboardPageProps) {
  const params = await searchParams;
  const activeFilter: FilterKey = FILTERS.some((f) => f.key === params.filter)
    ? (params.filter as FilterKey)
    : "all";
  const currentDashboardPath =
    activeFilter === "all" ? "/dashboard" : `/dashboard?filter=${activeFilter}`;

  if (!isSupabaseConfigured()) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-16">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-950">
          <h1 className="text-lg font-semibold">Supabase Setup Required</h1>
          <p className="mt-2 text-sm leading-relaxed">
            Set real values for <code>NEXT_PUBLIC_SUPABASE_URL</code>,{" "}
            <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, and{" "}
            <code>SUPABASE_SERVICE_ROLE_KEY</code> in <code>.env</code> (or{" "}
            <code>.env.local</code>), and run{" "}
            <code>supabase/migrations/0001_initial_schema.sql</code> in the
            Supabase SQL Editor.
          </p>
        </div>
      </main>
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: invoices, error } = await supabase
    .from("invoices")
    .select(
      "id, invoice_number, client_name, client_email, amount, currency, due_date, status, promise_date, reminders(id, sequence_number, status, scheduled_for)"
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  const allInvoices = ((invoices ?? []) as DashboardInvoiceRow[]).map((inv) => ({
    ...inv,
    reminders: [...(inv.reminders ?? [])].sort(
      (a, b) => a.sequence_number - b.sequence_number
    ),
  }));

  const hasDraftReminder = (inv: DashboardInvoiceRow) =>
    inv.status !== "paid" &&
    inv.status !== "payment_reported" &&
    inv.reminders.some((r) => r.status === "draft");

  const counts = {
    all: allInvoices.length,
    needs_approval: allInvoices.filter(hasDraftReminder).length,
    scheduled: allInvoices.filter((inv) => inv.status === "scheduled").length,
    responded: allInvoices.filter(
      (inv) => inv.status === "promised" || inv.status === "payment_reported"
    ).length,
    paid: allInvoices.filter((inv) => inv.status === "paid").length,
  };

  const filteredInvoices = allInvoices.filter((inv) => {
    switch (activeFilter) {
      case "needs_approval":
        return hasDraftReminder(inv);
      case "scheduled":
        return inv.status === "scheduled";
      case "responded":
        return inv.status === "promised" || inv.status === "payment_reported";
      case "paid":
        return inv.status === "paid";
      default:
        return true;
    }
  });

  return (
    <div className="min-h-screen bg-slate-50">
      <AppHeader userEmail={user.email ?? ""} showLoadSample />

      <main className="mx-auto max-w-6xl px-6 py-8">
        {params.notice && (
          <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            {params.notice}
          </div>
        )}
        {params.error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {params.error}
          </div>
        )}
        {error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            Failed to load invoices: {error.message}
          </div>
        )}

        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Invoices & Reminders
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Review, edit, and explicitly approve reminder drafts before
              anything is scheduled.
            </p>
          </div>
          <a
            href="/invoices/new"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
          >
            + New invoice
          </a>
        </div>

        {/* Summary cards */}
        <section className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Needs approval
            </div>
            <div className="mt-2 text-2xl font-semibold text-amber-700">
              {counts.needs_approval}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Invoices with draft reminders
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Scheduled
            </div>
            <div className="mt-2 text-2xl font-semibold text-blue-700">
              {counts.scheduled}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Approved reminder schedules
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Client responded
            </div>
            <div className="mt-2 text-2xl font-semibold text-emerald-700">
              {counts.responded}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Promise dates & payment reports
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Outstanding
            </div>
            <div className="mt-2 text-2xl font-semibold text-slate-900">
              {formatOutstandingTotals(allInvoices)}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Across unpaid invoices
            </div>
          </div>
        </section>

        {/* Filter tabs */}
        <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          {FILTERS.map((f) => {
            const isActive = f.key === activeFilter;
            const href =
              f.key === "all" ? "/dashboard" : `/dashboard?filter=${f.key}`;
            return (
              <a
                key={f.key}
                href={href}
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${
                  isActive
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span>{f.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-xs ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {counts[f.key]}
                </span>
              </a>
            );
          })}
        </div>

        {/* Invoice table / empty states */}
        {allInvoices.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <h2 className="text-base font-semibold text-slate-900">
              No invoices yet for this account
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
              Load 4 realistic sample invoices (draft, scheduled, promised, and
              payment reported) to test editing and approving right away.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <form action={loadSampleData}>
                <SubmitButton
                  pendingText="Loading..."
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
                >
                  Load 4 sample invoices
                </SubmitButton>
              </form>
              <a
                href="/invoices/new"
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Create manually
              </a>
            </div>
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
            No invoices match this filter.{" "}
            <a href="/dashboard" className="font-medium text-slate-900 underline">
              View all invoices
            </a>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full min-w-[880px] border-collapse text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Invoice</th>
                  <th className="px-5 py-3">Client</th>
                  <th className="px-5 py-3">Amount</th>
                  <th className="px-5 py-3">Due date</th>
                  <th className="px-5 py-3">Reminders (max 3)</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredInvoices.map((inv) => {
                  const statusMeta =
                    INVOICE_STATUS_META[inv.status] ?? INVOICE_STATUS_META.draft;
                  const nextApproved = inv.reminders
                    .filter((r) => r.status === "approved")
                    .sort((a, b) =>
                      a.scheduled_for.localeCompare(b.scheduled_for)
                    )[0];
                  const draftCount = inv.reminders.filter(
                    (r) => r.status === "draft"
                  ).length;

                  const updateStatusAction = updateInvoiceStatus.bind(
                    null,
                    inv.id
                  );
                  const confirmPaidAction = confirmPaymentFromDashboard.bind(
                    null,
                    inv.id
                  );

                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4">
                        <a
                          href={`/invoices/${inv.id}`}
                          className="font-semibold text-slate-900 hover:underline"
                        >
                          {inv.invoice_number}
                        </a>
                      </td>
                      <td className="px-5 py-4">
                        <div className="font-medium text-slate-900">
                          {inv.client_name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {inv.client_email}
                        </div>
                      </td>
                      <td className="px-5 py-4 font-semibold text-slate-900">
                        {formatMoney(inv.amount, inv.currency)}
                      </td>
                      <td className="px-5 py-4 text-slate-600">
                        {formatDate(inv.due_date)}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-1.5">
                          {[1, 2, 3].map((slot) => {
                            const r = inv.reminders.find(
                              (item) => item.sequence_number === slot
                            );
                            if (!r) {
                              return (
                                <span
                                  key={slot}
                                  title={`Reminder #${slot}: empty`}
                                  className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-dashed border-slate-200 text-xs text-slate-300"
                                >
                                  –
                                </span>
                              );
                            }
                            const rMeta =
                              REMINDER_STATUS_META[r.status] ??
                              REMINDER_STATUS_META.draft;
                            return (
                              <span
                                key={slot}
                                title={`Reminder #${slot}: ${rMeta.label} (${r.scheduled_for})`}
                                className={`inline-flex h-6 w-6 items-center justify-center rounded-md border text-xs font-semibold ${rMeta.className}`}
                              >
                                {rMeta.short}
                              </span>
                            );
                          })}
                        </div>
                        <div className="mt-1 text-xs text-slate-500">
                          {nextApproved
                            ? `Next: ${formatDate(nextApproved.scheduled_for)}`
                            : draftCount > 0 &&
                                inv.status !== "paid" &&
                                inv.status !== "payment_reported"
                              ? `${draftCount} draft${draftCount === 1 ? "" : "s"} to review`
                              : inv.reminders.length === 0
                                ? "No reminders"
                                : "No upcoming send"}
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusMeta.className}`}
                        >
                          {statusMeta.label}
                        </span>
                        <form
                          action={updateStatusAction}
                          className="mt-1.5 flex items-center gap-1.5"
                        >
                          <input
                            type="hidden"
                            name="return_to"
                            value={currentDashboardPath}
                          />
                          <select
                            key={`${inv.id}-${inv.status}`}
                            name="status"
                            aria-label={`Change status for ${inv.invoice_number}`}
                            defaultValue={inv.status}
                            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 outline-none focus:border-slate-900"
                          >
                            {STATUS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          <SubmitButton
                            pendingText="..."
                            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100"
                          >
                            Save
                          </SubmitButton>
                        </form>
                        {inv.status === "promised" && inv.promise_date && (
                          <div className="mt-1 text-xs text-purple-700">
                            Promised: {formatDate(inv.promise_date)}
                          </div>
                        )}
                        {inv.status === "payment_reported" && (
                          <div className="mt-1 text-xs text-emerald-700">
                            Needs manual confirm
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="flex flex-col items-end gap-1.5">
                          {inv.status === "payment_reported" && (
                            <form action={confirmPaidAction}>
                              <SubmitButton
                                pendingText="Confirming..."
                                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-emerald-700"
                              >
                                Confirm paid
                              </SubmitButton>
                            </form>
                          )}
                          <a
                            href={`/invoices/${inv.id}`}
                            className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                          >
                            {draftCount > 0 &&
                            inv.status !== "paid" &&
                            inv.status !== "payment_reported"
                              ? "Review & approve →"
                              : "Review / edit →"}
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-slate-500">
          <span className="font-medium text-slate-600">Reminder legend:</span>
          {(["draft", "approved", "sent", "cancelled"] as ReminderStatus[]).map(
            (st) => (
              <span key={st} className="inline-flex items-center gap-1.5">
                <span
                  className={`inline-flex h-5 w-5 items-center justify-center rounded border text-[10px] font-semibold ${REMINDER_STATUS_META[st].className}`}
                >
                  {REMINDER_STATUS_META[st].short}
                </span>
                {REMINDER_STATUS_META[st].label}
              </span>
            )
          )}
        </div>
      </main>
    </div>
  );
}
