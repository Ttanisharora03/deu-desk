export type InvoiceStatus =
  | "draft"
  | "scheduled"
  | "promised"
  | "payment_reported"
  | "paid";

export type ReminderStatus = "draft" | "approved" | "sent" | "cancelled";

export interface Profile {
  id: string;
  business_name: string | null;
  reply_to_email: string | null;
  default_upi_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Invoice {
  id: string;
  user_id: string;
  client_token: string;
  invoice_number: string;
  client_name: string;
  client_email: string;
  amount: number;
  currency: string;
  due_date: string;
  upi_id: string | null;
  notes: string | null;
  status: InvoiceStatus;
  promise_date: string | null;
  payment_reported_at: string | null;
  payment_note: string | null;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Reminder {
  id: string;
  invoice_id: string;
  user_id: string;
  sequence_number: 1 | 2 | 3;
  subject: string;
  body: string;
  scheduled_for: string;
  status: ReminderStatus;
  approved_at: string | null;
  sent_at: string | null;
  resend_email_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface InvoiceWithReminders extends Invoice {
  reminders: Reminder[];
}
