import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      redirect("/dashboard");
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
          DueDesk • Step 1: Auth & Per-User Isolation
        </span>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-900">
          Invoice follow-ups without the awkwardness
        </h1>
        <p className="mt-3 text-base leading-relaxed text-slate-600">
          Your own Claude drafts three polite payment reminders over MCP.
          DueDesk stores them privately per account, lets you edit and approve
          before anything goes out, and stops automatically when a client
          reports payment.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link
            href="/login"
            className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800"
          >
            Sign in or create account
          </Link>
          <Link
            href="/dashboard"
            className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Open dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
