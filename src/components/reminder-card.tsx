import {
  cancelReminder,
  restoreReminderAsDraft,
  saveReminder,
  sendReminderNow,
} from "@/app/invoices/actions";
import { formatDate, REMINDER_STATUS_META } from "@/lib/format";
import { SubmitButton } from "@/components/submit-button";
import type { InvoiceStatus, Reminder } from "@/types/database";

interface ReminderCardProps {
  invoiceId: string;
  invoiceStatus: InvoiceStatus;
  invoicePromiseDate: string | null;
  reminder: Reminder;
}

export function ReminderCard({
  invoiceId,
  invoiceStatus,
  invoicePromiseDate,
  reminder,
}: ReminderCardProps) {
  const meta = REMINDER_STATUS_META[reminder.status];
  const todayISO = new Date().toISOString().slice(0, 10);
  const isSent = reminder.status === "sent";
  const isCancelled = reminder.status === "cancelled";
  const isInvoiceStopped =
    invoiceStatus === "paid" || invoiceStatus === "payment_reported";
  const isBeforePromiseDate =
    invoiceStatus === "promised" &&
    Boolean(invoicePromiseDate) &&
    invoicePromiseDate! >= todayISO;
  const canEdit = !isSent && !isCancelled && !isInvoiceStopped;
  const canApprove = canEdit;
  const canSendNow =
    reminder.status === "approved" && !isInvoiceStopped && !isBeforePromiseDate;
  const canCancel =
    (reminder.status === "draft" || reminder.status === "approved") &&
    invoiceStatus !== "paid";
  const canRestore = isCancelled && !isInvoiceStopped;

  const saveAction = saveReminder.bind(null, invoiceId, reminder.id);
  const cancelAction = cancelReminder.bind(null, invoiceId, reminder.id);
  const restoreAction = restoreReminderAsDraft.bind(
    null,
    invoiceId,
    reminder.id
  );
  const sendNowAction = sendReminderNow.bind(null, invoiceId, reminder.id);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
            #{reminder.sequence_number}
          </span>
          <span
            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.className}`}
          >
            {meta.label}
          </span>
          <span className="text-xs text-slate-500">
            Scheduled: <strong>{formatDate(reminder.scheduled_for)}</strong>
          </span>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-500">
          {reminder.sent_at && <span>Sent {formatDate(reminder.sent_at)}</span>}
          {!reminder.sent_at && reminder.approved_at && (
            <span>Approved {formatDate(reminder.approved_at)}</span>
          )}
        </div>
      </div>

      <form action={saveAction} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label
              htmlFor={`subject-${reminder.id}`}
              className="block text-xs font-medium text-slate-600"
            >
              Email subject
            </label>
            <input
              id={`subject-${reminder.id}`}
              name="subject"
              type="text"
              required
              defaultValue={reminder.subject}
              disabled={!canEdit}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 disabled:bg-slate-50 disabled:text-slate-500"
            />
          </div>
          <div>
            <label
              htmlFor={`date-${reminder.id}`}
              className="block text-xs font-medium text-slate-600"
            >
              Scheduled date
            </label>
            <input
              id={`date-${reminder.id}`}
              name="scheduled_for"
              type="date"
              required
              defaultValue={reminder.scheduled_for}
              disabled={!canEdit}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 disabled:bg-slate-50 disabled:text-slate-500"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor={`body-${reminder.id}`}
            className="block text-xs font-medium text-slate-600"
          >
            Message body (exact text sent to client)
          </label>
          <textarea
            id={`body-${reminder.id}`}
            name="body"
            rows={5}
            required
            defaultValue={reminder.body}
            disabled={!canEdit}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm leading-relaxed text-slate-900 outline-none focus:border-slate-900 disabled:bg-slate-50 disabled:text-slate-500"
          />
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <SubmitButton
                pendingText="Saving..."
                name="intent"
                value="save_and_approve"
                disabled={!canApprove}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-slate-800"
              >
                {reminder.status === "approved"
                  ? "Save & keep approved"
                  : "Save & approve"}
              </SubmitButton>
              <SubmitButton
                pendingText="Saving..."
                name="intent"
                value="save_draft"
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
              >
                {reminder.status === "approved"
                  ? "Save & revert to draft"
                  : "Save draft"}
              </SubmitButton>
            </div>
            {reminder.status === "draft" && (
              <span className="text-xs text-slate-500">
                Approve first before sending.
              </span>
            )}
            {reminder.status === "approved" && isBeforePromiseDate && (
              <span className="text-xs text-purple-700">
                Paused until promised date ({formatDate(invoicePromiseDate)})
                passes.
              </span>
            )}
          </div>
        )}
      </form>

      {(canSendNow || canCancel || canRestore) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div>
            {canSendNow && (
              <form action={sendNowAction} className="inline-flex items-center gap-2">
                <SubmitButton
                  pendingText="Sending..."
                  className="rounded-lg border border-blue-300 bg-blue-50 px-3.5 py-1.5 text-xs font-medium text-blue-900 transition hover:bg-blue-100"
                >
                  Send now via Resend
                </SubmitButton>
                <span className="text-[11px] text-slate-500">
                  Sends the saved approved text immediately
                </span>
              </form>
            )}
          </div>
          <div className="flex items-center gap-4">
            {canCancel && (
              <form action={cancelAction}>
                <SubmitButton
                  pendingText="Cancelling..."
                  className="text-xs font-medium text-slate-500 transition hover:text-red-700"
                >
                  Cancel reminder
                </SubmitButton>
              </form>
            )}
            {canRestore && (
              <form action={restoreAction}>
                <SubmitButton
                  pendingText="Restoring..."
                  className="text-xs font-medium text-slate-700 underline transition hover:text-slate-900"
                >
                  Restore as draft
                </SubmitButton>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
