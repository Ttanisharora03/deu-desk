import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { AppHeader } from "@/components/app-header";
import { SubmitButton } from "@/components/submit-button";
import { createInvoice } from "@/app/invoices/actions";
import { daysFromTodayISO } from "@/lib/format";

export const dynamic = "force-dynamic";

interface NewInvoicePageProps {
  searchParams: Promise<{ error?: string }>;
}

export default async function NewInvoicePage({
  searchParams,
}: NewInvoicePageProps) {
  const params = await searchParams;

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

  const { data: profile } = await supabase
    .from("profiles")
    .select("default_upi_id")
    .eq("id", user.id)
    .maybeSingle();

  return (
    <div className="min-h-screen bg-slate-50">
      <AppHeader userEmail={user.email ?? ""} />

      <main className="mx-auto max-w-3xl px-6 py-8">
        <div className="mb-4">
          <a
            href="/dashboard"
            className="text-sm font-medium text-slate-600 transition hover:text-slate-900"
          >
            ← Back to dashboard
          </a>
        </div>

        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          New invoice
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Add an invoice manually with up to 3 polite reminder drafts. Nothing
          sends until you approve.
        </p>

        {params.error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {params.error}
          </div>
        )}

        <form action={createInvoice} className="mt-6 space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              Invoice details
            </h2>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="invoice_number"
                  className="block text-xs font-medium text-slate-600"
                >
                  Invoice number *
                </label>
                <input
                  id="invoice_number"
                  name="invoice_number"
                  type="text"
                  required
                  placeholder="INV-2026-201"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label
                  htmlFor="amount"
                  className="block text-xs font-medium text-slate-600"
                >
                  Amount *
                </label>
                <input
                  id="amount"
                  name="amount"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  placeholder="15000"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                />
              </div>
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
                  defaultValue="INR"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase text-slate-900 outline-none focus:border-slate-900"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="client_name"
                  className="block text-xs font-medium text-slate-600"
                >
                  Client name *
                </label>
                <input
                  id="client_name"
                  name="client_name"
                  type="text"
                  required
                  placeholder="Aarav Mehta"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label
                  htmlFor="client_email"
                  className="block text-xs font-medium text-slate-600"
                >
                  Client email *
                </label>
                <input
                  id="client_email"
                  name="client_email"
                  type="email"
                  required
                  placeholder="client@example.com"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="due_date"
                  className="block text-xs font-medium text-slate-600"
                >
                  Due date *
                </label>
                <input
                  id="due_date"
                  name="due_date"
                  type="date"
                  required
                  defaultValue={daysFromTodayISO(3)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label
                  htmlFor="upi_id"
                  className="block text-xs font-medium text-slate-600"
                >
                  UPI ID (optional)
                </label>
                <input
                  id="upi_id"
                  name="upi_id"
                  type="text"
                  defaultValue={profile?.default_upi_id ?? ""}
                  placeholder="yourname@upi"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="notes"
                className="block text-xs font-medium text-slate-600"
              >
                Notes (optional)
              </label>
              <input
                id="notes"
                name="notes"
                type="text"
                placeholder="Website redesign milestone 2"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
              />
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Optional reminder drafts (up to 3)
              </h2>
              <p className="text-xs text-slate-500">
                Leave blank to add later, or enter polite drafts directly. All
                reminders start as unapproved drafts.
              </p>
            </div>

            {([1, 2, 3] as const).map((seq) => (
              <div
                key={seq}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Reminder #{seq}
                  </span>
                  <input
                    name={`reminder_${seq}_date`}
                    type="date"
                    defaultValue={daysFromTodayISO(seq * 3)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900 outline-none focus:border-slate-900"
                  />
                </div>
                <input
                  name={`reminder_${seq}_subject`}
                  type="text"
                  placeholder={`Subject for reminder #${seq}`}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                />
                <textarea
                  name={`reminder_${seq}_body`}
                  rows={2}
                  placeholder={`Polite message body for reminder #${seq}`}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                />
              </div>
            ))}
          </section>

          <div className="flex items-center gap-3">
            <SubmitButton
              pendingText="Creating..."
              className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800"
            >
              Create invoice
            </SubmitButton>
            <a
              href="/dashboard"
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Cancel
            </a>
          </div>
        </form>
      </main>
    </div>
  );
}
