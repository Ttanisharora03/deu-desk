"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/submit-button";
import {
  createMcpToken,
  revokeMcpToken,
  type CreateTokenState,
} from "@/app/settings/actions";

export interface McpTokenRow {
  id: string;
  label: string;
  created_at: string;
  last_used_at: string | null;
}

interface McpTokensPanelProps {
  endpointUrl: string;
  tokens: McpTokenRow[];
}

const initialState: CreateTokenState = {};

export function McpTokensPanel({ endpointUrl, tokens }: McpTokensPanelProps) {
  const [state, formAction, isPending] = useActionState(
    createMcpToken,
    initialState
  );
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedConfig, setCopiedConfig] = useState(false);
  const [dismissedTokenId, setDismissedTokenId] = useState<string | null>(null);

  const showCreatedBanner = Boolean(
    state.createdToken &&
      state.createdTokenId &&
      dismissedTokenId !== state.createdTokenId &&
      tokens.some((t) => t.id === state.createdTokenId)
  );

  const claudeConfig = JSON.stringify(
    {
      mcpServers: {
        duedesk: {
          command: "npx",
          args: [
            "-y",
            "mcp-remote",
            endpointUrl,
            "--header",
            `Authorization: Bearer ${showCreatedBanner ? state.createdToken : "YOUR_SECRET_KEY"}`,
          ],
        },
      },
    },
    null,
    2
  );

  async function copyText(text: string, onDone: (v: boolean) => void) {
    await navigator.clipboard.writeText(text);
    onDone(true);
    setTimeout(() => onDone(false), 2000);
  }

  return (
    <div className="space-y-6">
      {/* Generate new key */}
      <form
        action={formAction}
        className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
      >
        <div className="min-w-[220px] flex-1">
          <label
            htmlFor="label"
            className="block text-xs font-medium text-slate-600"
          >
            Key label
          </label>
          <input
            id="label"
            name="label"
            type="text"
            defaultValue="Claude Desktop"
            maxLength={60}
            placeholder="Claude Desktop / Work laptop"
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
          />
        </div>
        <button
          type="submit"
          disabled={isPending}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-50"
        >
          {isPending ? "Generating..." : "Generate secret key"}
        </button>
      </form>

      {state.error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {state.error}
        </div>
      )}

      {/* One-time reveal */}
      {showCreatedBanner && state.createdToken && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-950">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-semibold">
                Save your secret key now ({state.createdLabel})
              </div>
              <p className="mt-1 text-xs text-emerald-900">
                DueDesk stores only a SHA-256 hash — this key will not be shown
                again.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDismissedTokenId(state.createdTokenId ?? null)}
              className="text-xs font-medium text-emerald-800 hover:underline"
            >
              Dismiss
            </button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="flex-1 overflow-x-auto rounded-lg border border-emerald-200 bg-white px-3 py-2 font-mono text-xs text-slate-900">
              {state.createdToken}
            </code>
            <button
              type="button"
              onClick={() => copyText(state.createdToken!, setCopiedKey)}
              className="rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-emerald-800"
            >
              {copiedKey ? "Copied!" : "Copy key"}
            </button>
          </div>
        </div>
      )}

      {/* Active tokens table */}
      <div>
        <h3 className="mb-2 text-sm font-semibold text-slate-900">
          Active secret keys ({tokens.length})
        </h3>
        {tokens.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500">
            No MCP secret keys yet. Generate one above to connect Claude.
          </p>
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Label</th>
                  <th className="px-4 py-2.5">Created</th>
                  <th className="px-4 py-2.5">Last used</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {tokens.map((t) => (
                  <tr key={t.id}>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {t.label}
                    </td>
                    <td
                      suppressHydrationWarning
                      className="px-4 py-3 text-xs text-slate-600"
                    >
                      {new Date(t.created_at).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </td>
                    <td
                      suppressHydrationWarning
                      className="px-4 py-3 text-xs text-slate-600"
                    >
                      {t.last_used_at
                        ? new Date(t.last_used_at).toLocaleString("en-IN")
                        : "Never"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <form action={revokeMcpToken.bind(null, t.id)}>
                        <SubmitButton
                          pendingText="Revoking..."
                          className="text-xs font-medium text-red-700 hover:underline"
                        >
                          Revoke
                        </SubmitButton>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Setup instructions */}
      <div className="rounded-xl border border-slate-200 bg-slate-900 p-4 text-slate-100">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              MCP Endpoint
            </div>
            <code className="text-sm text-emerald-300">{endpointUrl}</code>
          </div>
          <button
            type="button"
            onClick={() => copyText(claudeConfig, setCopiedConfig)}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
          >
            {copiedConfig ? "Copied config!" : "Copy Claude config"}
          </button>
        </div>
        <p className="mt-3 text-xs text-slate-300">
          Add this to <code>claude_desktop_config.json</code> (uses free{" "}
          <code>mcp-remote</code> bridge):
        </p>
        <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-950 p-3 text-xs text-slate-200">
          {claudeConfig}
        </pre>
        <p className="mt-2 text-xs text-slate-400">
          Tools exposed: <code>add_invoice</code>, <code>list_invoices</code>,{" "}
          <code>update_reminder</code>, <code>mark_paid</code>.
        </p>
      </div>
    </div>
  );
}
