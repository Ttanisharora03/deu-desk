import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { resolveAppBaseUrl } from "@/lib/app-url";
import { AppHeader } from "@/components/app-header";
import { SubmitButton } from "@/components/submit-button";
import {
  McpTokensPanel,
  type McpTokenRow,
} from "@/components/mcp-tokens-panel";
import { updateProfile } from "@/app/settings/actions";

export const dynamic = "force-dynamic";

interface SettingsPageProps {
  searchParams: Promise<{ notice?: string; error?: string }>;
}

export default async function SettingsPage({
  searchParams,
}: SettingsPageProps) {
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
    .select("business_name, reply_to_email, default_upi_id")
    .eq("id", user.id)
    .maybeSingle();

  const { data: tokenRows } = await supabase
    .from("mcp_tokens")
    .select("id, label, created_at, last_used_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  const appUrl = resolveAppBaseUrl(await headers());
  const endpointUrl = `${appUrl}/api/mcp`;
  const adminConfigured = isSupabaseAdminConfigured();

  return (
    <div className="min-h-screen bg-slate-50">
      <AppHeader userEmail={user.email ?? ""} />

      <main className="mx-auto max-w-4xl px-6 py-8 space-y-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Settings & Claude MCP
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Configure your invoice defaults and manage per-user secret keys for
            the remote MCP server.
          </p>
        </div>

        {params.notice && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            {params.notice}
          </div>
        )}
        {params.error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {params.error}
          </div>
        )}

        {/* Profile defaults */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-base font-semibold text-slate-900">
            Business & payment defaults
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Used as fallbacks when Claude creates an invoice via MCP.
          </p>

          <form action={updateProfile} className="mt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="business_name"
                  className="block text-xs font-medium text-slate-600"
                >
                  Business / freelancer name
                </label>
                <input
                  id="business_name"
                  name="business_name"
                  type="text"
                  defaultValue={profile?.business_name ?? ""}
                  placeholder="Studio North"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label
                  htmlFor="reply_to_email"
                  className="block text-xs font-medium text-slate-600"
                >
                  Reply-to email
                </label>
                <input
                  id="reply_to_email"
                  name="reply_to_email"
                  type="email"
                  defaultValue={profile?.reply_to_email ?? user.email ?? ""}
                  placeholder="you@example.com"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label
                  htmlFor="default_upi_id"
                  className="block text-xs font-medium text-slate-600"
                >
                  Default UPI ID
                </label>
                <input
                  id="default_upi_id"
                  name="default_upi_id"
                  type="text"
                  defaultValue={profile?.default_upi_id ?? ""}
                  placeholder="yourname@upi"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
                />
              </div>
            </div>
            <SubmitButton
              pendingText="Saving..."
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
            >
              Save defaults
            </SubmitButton>
          </form>
        </section>

        {/* MCP server & tokens */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Remote MCP secret keys
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Each key grants Claude access strictly to your own invoices.
              Keys are stored as SHA-256 hashes and can be revoked anytime.
            </p>
          </div>

          {!adminConfigured && (
            <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
              <strong>Env var reminder:</strong> Add{" "}
              <code>SUPABASE_SERVICE_ROLE_KEY</code> to <code>.env.local</code>{" "}
              (and Vercel) so <code>/api/mcp</code> can verify secret keys and
              scope queries to the owning user. Never expose that key to the
              browser.
            </div>
          )}

          <McpTokensPanel
            endpointUrl={endpointUrl}
            tokens={(tokenRows ?? []) as McpTokenRow[]}
          />
        </section>
      </main>
    </div>
  );
}
