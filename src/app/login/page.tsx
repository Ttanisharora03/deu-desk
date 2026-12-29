import Link from "next/link";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { AuthForm } from "@/components/auth-form";

interface LoginPageProps {
  searchParams: Promise<{
    mode?: string;
    error?: string;
    message?: string;
    next?: string;
  }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const configured = isSupabaseConfigured();
  const initialMode = params.mode === "signup" ? "signup" : "signin";
  const nextPath =
    params.next && params.next.startsWith("/") && !params.next.startsWith("//")
      ? params.next
      : "/dashboard";

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <div className="mb-6 text-center">
        <Link href="/" className="text-xl font-semibold text-slate-900">
          DueDesk
        </Link>
        <p className="mt-1 text-sm text-slate-600">
          Sign in to view and approve your invoices
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        {!configured && (
          <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
            <strong>Supabase not configured yet:</strong> Copy{" "}
            <code>.env.example</code> to <code>.env.local</code>, add your
            Supabase URL and anon key, and run{" "}
            <code>supabase/migrations/0001_initial_schema.sql</code>.
          </div>
        )}

        {params.error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {params.error}
          </div>
        )}

        {params.message && (
          <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            {params.message}
          </div>
        )}

        <AuthForm
          initialMode={initialMode}
          nextPath={nextPath}
          disabled={!configured}
        />
      </div>
    </main>
  );
}
