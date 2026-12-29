import type { InvoiceStatus, ReminderStatus } from "@/types/database";

export const INVOICE_STATUS_META: Record<
  InvoiceStatus,
  { label: string; className: string; description: string }
> = {
  draft: {
    label: "Draft",
    className: "border-amber-200 bg-amber-50 text-amber-800",
    description: "Waiting for your review and approval before anything sends.",
  },
  scheduled: {
    label: "Scheduled",
    className: "border-blue-200 bg-blue-50 text-blue-800",
    description: "Approved reminders will run on their scheduled dates.",
  },
  promised: {
    label: "Promise date",
    className: "border-purple-200 bg-purple-50 text-purple-800",
    description: "Client shared a promised payment date.",
  },
  payment_reported: {
    label: "Payment reported",
    className: "border-emerald-200 bg-emerald-50 text-emerald-800",
    description: "Reminders stopped. Confirm funds received to mark paid.",
  },
  paid: {
    label: "Paid",
    className: "border-slate-200 bg-slate-100 text-slate-700",
    description: "Payment confirmed and all unsent reminders cancelled.",
  },
};

export const REMINDER_STATUS_META: Record<
  ReminderStatus,
  { label: string; className: string; short: string }
> = {
  draft: {
    label: "Draft",
    className: "border-amber-200 bg-amber-50 text-amber-800",
    short: "D",
  },
  approved: {
    label: "Approved",
    className: "border-blue-200 bg-blue-50 text-blue-800",
    short: "A",
  },
  sent: {
    label: "Sent",
    className: "border-emerald-200 bg-emerald-50 text-emerald-800",
    short: "S",
  },
  cancelled: {
    label: "Cancelled",
    className: "border-slate-200 bg-slate-100 text-slate-500",
    short: "C",
  },
};

export function formatMoney(amount: number, currency = "INR"): string {
  const numericAmount = Number(amount);
  const locale = currency.toUpperCase() === "INR" ? "en-IN" : "en-US";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: currency.toUpperCase(),
      maximumFractionDigits: numericAmount % 1 === 0 ? 0 : 2,
    }).format(numericAmount);
  } catch {
    return `${currency} ${numericAmount.toLocaleString()}`;
  }
}

export function formatDate(dateString: string | null): string {
  if (!dateString) return "—";
  const parsed = dateString.includes("T")
    ? new Date(dateString)
    : new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateString;
  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function daysFromTodayISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function buildUpiLink(params: {
  upiId: string | null;
  payeeName?: string | null;
  amount: number;
  currency?: string;
  invoiceNumber: string;
}): string | null {
  const upiId = params.upiId?.trim();
  if (!upiId) return null;

  const query = new URLSearchParams({
    pa: upiId,
    pn: params.payeeName?.trim() || "DueDesk",
    am: Number(params.amount).toFixed(2),
    cu: (params.currency || "INR").toUpperCase(),
    tn: `Invoice ${params.invoiceNumber}`,
  });

  return `upi://pay?${query.toString()}`;
}
