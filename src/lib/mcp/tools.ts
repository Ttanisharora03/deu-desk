import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildUpiLink, daysFromTodayISO } from "@/lib/format";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const reminderInputSchema = z.object({
  sequence_number: z
    .number()
    .int()
    .min(1)
    .max(3)
    .optional()
    .describe("Optional slot number (1, 2, or 3). Assigned sequentially if omitted."),
  subject: z.string().min(1).max(200).describe("Polite email subject line."),
  body: z
    .string()
    .min(1)
    .max(4000)
    .describe("Polite email body text. Always saved as draft for user approval."),
  scheduled_for: z
    .string()
    .regex(DATE_REGEX, "Use YYYY-MM-DD format")
    .optional()
    .describe("Scheduled send date (YYYY-MM-DD). Defaults to due date offsets."),
});

const invoiceStatusEnum = z.enum([
  "draft",
  "scheduled",
  "promised",
  "payment_reported",
  "paid",
]);

function getAppBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(
    /\/$/,
    ""
  );
}

function jsonToolResult(data: unknown, isError = false) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(data, null, 2),
      },
    ],
    isError,
  };
}

/**
 * Creates a fresh stateless McpServer scoped exclusively to one authenticated userId.
 * Zero AI calls happen here — Claude writes the polite reminder drafts and calls these tools.
 */
export function createDueDeskMcpServer(userId: string): McpServer {
  const server = new McpServer({
    name: "duedesk",
    version: "0.1.0",
  });

  // 1. add_invoice
  server.registerTool(
    "add_invoice",
    {
      title: "Add Invoice",
      description:
        "Create an invoice record and up to 3 polite reminder drafts for the signed-in user. Nothing is approved or sent automatically — the user reviews and approves in DueDesk.",
      inputSchema: {
        invoice_number: z
          .string()
          .min(1)
          .max(64)
          .describe("Invoice identifier, e.g. INV-2026-201."),
        client_name: z.string().min(1).max(200).describe("Client or company name."),
        client_email: z.email().describe("Client email address."),
        amount: z.number().min(0).describe("Total invoice amount."),
        currency: z
          .string()
          .min(3)
          .max(3)
          .default("INR")
          .describe("3-letter ISO currency code (default INR)."),
        due_date: z
          .string()
          .regex(DATE_REGEX, "Use YYYY-MM-DD format")
          .describe("Invoice due date in YYYY-MM-DD format."),
        upi_id: z
          .string()
          .max(120)
          .optional()
          .describe("Optional UPI ID. Falls back to the user's profile default."),
        notes: z.string().max(1000).optional().describe("Optional invoice notes."),
        reminders: z
          .array(reminderInputSchema)
          .max(3, "At most 3 reminders are allowed per invoice.")
          .optional()
          .describe("Up to 3 polite reminder drafts."),
      },
    },
    async (args) => {
      const admin = createAdminClient();
      const baseUrl = getAppBaseUrl();

      // Fall back to user's saved default UPI ID & business name
      const { data: profile } = await admin
        .from("profiles")
        .select("business_name, default_upi_id")
        .eq("id", userId)
        .maybeSingle();

      const resolvedUpiId =
        args.upi_id?.trim() || profile?.default_upi_id || null;
      const currency = args.currency.toUpperCase();

      const { data: invoice, error: invError } = await admin
        .from("invoices")
        .insert({
          user_id: userId,
          invoice_number: args.invoice_number.trim(),
          client_name: args.client_name.trim(),
          client_email: args.client_email.trim(),
          amount: args.amount,
          currency,
          due_date: args.due_date,
          upi_id: resolvedUpiId,
          notes: args.notes?.trim() || null,
          status: "draft",
        })
        .select("*")
        .single();

      if (invError || !invoice) {
        return jsonToolResult(
          { error: invError?.message ?? "Failed to create invoice." },
          true
        );
      }

      const reminderInputs = args.reminders ?? [];
      const usedSlots = new Set<number>();
      const remindersToInsert: {
        invoice_id: string;
        user_id: string;
        sequence_number: 1 | 2 | 3;
        subject: string;
        body: string;
        scheduled_for: string;
        status: "draft";
      }[] = [];

      const defaultOffsets = [0, 3, 7];

      for (let i = 0; i < reminderInputs.length; i += 1) {
        const item = reminderInputs[i];
        const slot =
          item.sequence_number && !usedSlots.has(item.sequence_number)
            ? (item.sequence_number as 1 | 2 | 3)
            : ([1, 2, 3] as const).find((n) => !usedSlots.has(n));

        if (!slot) continue;
        usedSlots.add(slot);

        const defaultDate = (() => {
          const due = new Date(`${args.due_date}T00:00:00Z`);
          if (Number.isNaN(due.getTime())) {
            return daysFromTodayISO(defaultOffsets[slot - 1] ?? 3);
          }
          due.setUTCDate(due.getUTCDate() + (defaultOffsets[slot - 1] ?? 3));
          return due.toISOString().slice(0, 10);
        })();

        remindersToInsert.push({
          invoice_id: invoice.id,
          user_id: userId,
          sequence_number: slot,
          subject: item.subject.trim(),
          body: item.body.trim(),
          scheduled_for: item.scheduled_for || defaultDate,
          status: "draft",
        });
      }

      let createdReminders: unknown[] = [];
      if (remindersToInsert.length > 0) {
        const { data: remData, error: remError } = await admin
          .from("reminders")
          .insert(remindersToInsert)
          .select("id, sequence_number, subject, scheduled_for, status");

        if (remError) {
          return jsonToolResult(
            {
              error: `Invoice created (${invoice.id}) but reminders failed: ${remError.message}`,
            },
            true
          );
        }
        createdReminders = remData ?? [];
      }

      return jsonToolResult({
        message:
          "Invoice and reminder drafts created. Open review_url to edit and approve before anything sends.",
        invoice: {
          id: invoice.id,
          invoice_number: invoice.invoice_number,
          client_name: invoice.client_name,
          client_email: invoice.client_email,
          amount: Number(invoice.amount),
          currency: invoice.currency,
          due_date: invoice.due_date,
          status: invoice.status,
          upi_link: buildUpiLink({
            upiId: invoice.upi_id,
            payeeName: profile?.business_name,
            amount: invoice.amount,
            currency: invoice.currency,
            invoiceNumber: invoice.invoice_number,
          }),
          review_url: `${baseUrl}/invoices/${invoice.id}`,
          client_url: `${baseUrl}/p/${invoice.client_token}`,
        },
        reminders: createdReminders,
      });
    }
  );

  // 2. list_invoices
  server.registerTool(
    "list_invoices",
    {
      title: "List Invoices",
      description:
        "List only the authenticated user's invoices along with their reminder approval/send states and any client promise date or payment report.",
      inputSchema: {
        status: invoiceStatusEnum
          .optional()
          .describe("Optional invoice status filter."),
        limit: z
          .number()
          .int()
          .min(1)
          .max(50)
          .default(20)
          .describe("Max number of invoices to return (1-50)."),
      },
    },
    async (args) => {
      const admin = createAdminClient();
      const baseUrl = getAppBaseUrl();

      let query = admin
        .from("invoices")
        .select(
          "id, invoice_number, client_name, client_email, amount, currency, due_date, upi_id, status, promise_date, payment_reported_at, payment_note, paid_at, created_at, reminders(id, sequence_number, subject, body, scheduled_for, status, approved_at, sent_at)"
        )
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(args.limit);

      if (args.status) {
        query = query.eq("status", args.status);
      }

      const { data, error } = await query;

      if (error) {
        return jsonToolResult({ error: error.message }, true);
      }

      const formatted = (data ?? []).map((inv) => ({
        ...inv,
        amount: Number(inv.amount),
        review_url: `${baseUrl}/invoices/${inv.id}`,
        reminders: [...(inv.reminders ?? [])].sort(
          (a, b) => a.sequence_number - b.sequence_number
        ),
      }));

      return jsonToolResult({
        count: formatted.length,
        invoices: formatted,
      });
    }
  );

  // 3. update_reminder
  server.registerTool(
    "update_reminder",
    {
      title: "Update Reminder",
      description:
        "Update an unsent reminder draft (by reminder_id, or invoice_id + sequence_number 1..3). Edited reminders are always reset to draft so the user must approve them in DueDesk before sending.",
      inputSchema: {
        reminder_id: z
          .uuid()
          .optional()
          .describe("UUID of the reminder to update."),
        invoice_id: z
          .uuid()
          .optional()
          .describe("Invoice UUID (used together with sequence_number)."),
        sequence_number: z
          .number()
          .int()
          .min(1)
          .max(3)
          .optional()
          .describe("Reminder slot (1, 2, or 3) when specifying invoice_id."),
        subject: z.string().min(1).max(200).optional(),
        body: z.string().min(1).max(4000).optional(),
        scheduled_for: z
          .string()
          .regex(DATE_REGEX, "Use YYYY-MM-DD format")
          .optional(),
      },
    },
    async (args) => {
      if (!args.subject && !args.body && !args.scheduled_for) {
        return jsonToolResult(
          { error: "Provide at least one field to update: subject, body, or scheduled_for." },
          true
        );
      }

      if (!args.reminder_id && !(args.invoice_id && args.sequence_number)) {
        return jsonToolResult(
          { error: "Provide reminder_id, or both invoice_id and sequence_number (1-3)." },
          true
        );
      }

      const admin = createAdminClient();
      const baseUrl = getAppBaseUrl();

      let lookup = admin
        .from("reminders")
        .select("id, invoice_id, sequence_number, status")
        .eq("user_id", userId);

      if (args.reminder_id) {
        lookup = lookup.eq("id", args.reminder_id);
      } else {
        lookup = lookup
          .eq("invoice_id", args.invoice_id!)
          .eq("sequence_number", args.sequence_number!);
      }

      const { data: existing, error: fetchError } = await lookup.maybeSingle();

      if (fetchError) {
        return jsonToolResult({ error: fetchError.message }, true);
      }

      if (!existing) {
        return jsonToolResult(
          { error: "Reminder not found for this account." },
          true
        );
      }

      if (existing.status === "sent") {
        return jsonToolResult(
          { error: "Cannot update a reminder that has already been sent." },
          true
        );
      }

      const { data: invoice } = await admin
        .from("invoices")
        .select("id, status")
        .eq("id", existing.invoice_id)
        .eq("user_id", userId)
        .maybeSingle();

      if (!invoice) {
        return jsonToolResult({ error: "Parent invoice not found." }, true);
      }

      if (invoice.status === "paid" || invoice.status === "payment_reported") {
        return jsonToolResult(
          {
            error: `Cannot update reminders while invoice status is '${invoice.status}'.`,
          },
          true
        );
      }

      const patch: Record<string, unknown> = {
        // Any update via MCP requires fresh human approval in the dashboard.
        status: "draft",
        approved_at: null,
      };
      if (args.subject !== undefined) patch.subject = args.subject.trim();
      if (args.body !== undefined) patch.body = args.body.trim();
      if (args.scheduled_for !== undefined)
        patch.scheduled_for = args.scheduled_for;

      const { data: updated, error: updateError } = await admin
        .from("reminders")
        .update(patch)
        .eq("id", existing.id)
        .eq("user_id", userId)
        .select("id, invoice_id, sequence_number, subject, body, scheduled_for, status")
        .single();

      if (updateError || !updated) {
        return jsonToolResult(
          { error: updateError?.message ?? "Failed to update reminder." },
          true
        );
      }

      return jsonToolResult({
        message:
          "Reminder updated and reset to draft. Approve it at review_url before it can be sent.",
        reminder: updated,
        review_url: `${baseUrl}/invoices/${existing.invoice_id}`,
      });
    }
  );

  // 4. mark_paid
  server.registerTool(
    "mark_paid",
    {
      title: "Mark Invoice Paid",
      description:
        "Mark one of the user's invoices as paid and immediately cancel all unsent reminders.",
      inputSchema: {
        invoice_id: z.uuid().optional().describe("Invoice UUID."),
        invoice_number: z
          .string()
          .min(1)
          .max(64)
          .optional()
          .describe("Invoice number (e.g. INV-2026-101) if UUID is unknown."),
      },
    },
    async (args) => {
      if (!args.invoice_id && !args.invoice_number) {
        return jsonToolResult(
          { error: "Provide either invoice_id or invoice_number." },
          true
        );
      }

      const admin = createAdminClient();
      const baseUrl = getAppBaseUrl();

      let lookup = admin
        .from("invoices")
        .select("id, invoice_number, status")
        .eq("user_id", userId);

      if (args.invoice_id) {
        lookup = lookup.eq("id", args.invoice_id);
      } else {
        lookup = lookup.eq("invoice_number", args.invoice_number!.trim());
      }

      const { data: matches, error: findError } = await lookup;

      if (findError) {
        return jsonToolResult({ error: findError.message }, true);
      }

      if (!matches || matches.length === 0) {
        return jsonToolResult(
          { error: "Invoice not found for this account." },
          true
        );
      }

      if (matches.length > 1) {
        return jsonToolResult(
          {
            error:
              "Multiple invoices share that invoice_number. Please pass invoice_id instead.",
            matches: matches.map((m) => ({
              id: m.id,
              invoice_number: m.invoice_number,
              status: m.status,
            })),
          },
          true
        );
      }

      const target = matches[0];
      const nowIso = new Date().toISOString();

      const { data: updatedInvoice, error: invError } = await admin
        .from("invoices")
        .update({ status: "paid", paid_at: nowIso })
        .eq("id", target.id)
        .eq("user_id", userId)
        .select("id, invoice_number, status, paid_at")
        .single();

      if (invError || !updatedInvoice) {
        return jsonToolResult(
          { error: invError?.message ?? "Failed to mark invoice paid." },
          true
        );
      }

      const { data: cancelled } = await admin
        .from("reminders")
        .update({ status: "cancelled" })
        .eq("invoice_id", target.id)
        .eq("user_id", userId)
        .in("status", ["draft", "approved"])
        .select("id");

      return jsonToolResult({
        message: "Invoice marked paid and unsent reminders cancelled.",
        invoice: {
          ...updatedInvoice,
          review_url: `${baseUrl}/invoices/${updatedInvoice.id}`,
        },
        cancelled_reminders_count: cancelled?.length ?? 0,
      });
    }
  );

  return server;
}
