import { signOut } from "@/app/login/actions";
import { loadSampleData } from "@/app/invoices/actions";
import { SubmitButton } from "@/components/submit-button";

interface AppHeaderProps {
  userEmail: string;
  showLoadSample?: boolean;
}

export function AppHeader({ userEmail, showLoadSample = false }: AppHeaderProps) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
        <div className="flex items-center gap-6">
          <a
            href="/dashboard"
            className="text-lg font-semibold tracking-tight text-slate-900"
          >
            DueDesk
          </a>
          <nav className="flex items-center gap-4 text-sm font-medium text-slate-600">
            <a
              href="/dashboard"
              className="transition hover:text-slate-900"
            >
              Dashboard
            </a>
            <a
              href="/invoices/new"
              className="transition hover:text-slate-900"
            >
              + New invoice
            </a>
            <a
              href="/settings"
              className="transition hover:text-slate-900"
            >
              Settings / MCP
            </a>
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="hidden text-xs text-slate-500 sm:inline">
            {userEmail}
          </span>
          {showLoadSample && (
            <form action={loadSampleData}>
              <SubmitButton
                pendingText="Loading..."
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Load sample data
              </SubmitButton>
            </form>
          )}
          <form action={signOut}>
            <SubmitButton
              pendingText="Signing out..."
              className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-sm font-medium text-white transition hover:bg-slate-800"
            >
              Sign out
            </SubmitButton>
          </form>
        </div>
      </div>
    </header>
  );
}
