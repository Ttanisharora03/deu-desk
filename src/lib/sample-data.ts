import { daysFromTodayISO } from "@/lib/format";
import type { InvoiceStatus, ReminderStatus } from "@/types/database";

export interface SampleReminderSeed {
  sequence_number: 1 | 2 | 3;
  subject: string;
  body: string;
  scheduled_for: string;
  status: ReminderStatus;
  approved_at?: string | null;
  sent_at?: string | null;
}

export interface SampleInvoiceSeed {
  invoice_number: string;
  client_name: string;
  client_email: string;
  amount: number;
  currency: string;
  due_date: string;
  upi_id: string;
  notes: string;
  status: InvoiceStatus;
  promise_date?: string | null;
  payment_reported_at?: string | null;
  payment_note?: string | null;
  reminders: SampleReminderSeed[];
}

export function getSampleInvoices(): SampleInvoiceSeed[] {
  const nowIso = new Date().toISOString();
  const yesterdayIso = new Date(Date.now() - 86_400_000).toISOString();
  const threeDaysAgoIso = new Date(Date.now() - 3 * 86_400_000).toISOString();

  return [
    {
      invoice_number: "INV-2026-101",
      client_name: "Aarav Mehta (Acme Labs)",
      client_email: "aarav@acmelabs.example",
      amount: 24000,
      currency: "INR",
      due_date: daysFromTodayISO(2),
      upi_id: "studionorth@upi",
      notes: "Q4 landing page design & responsive handoff.",
      status: "draft",
      reminders: [
        {
          sequence_number: 1,
          subject: "Gentle reminder: Invoice INV-2026-101 due in 2 days",
          body: "Hi Aarav,\n\nHope your week is going smoothly! Just a quick, friendly note that Invoice INV-2026-101 for ₹24,000 is due in two days.\n\nPlease let me know if you need the PDF resent or have any questions.\n\nWarm regards,\nStudio North",
          scheduled_for: daysFromTodayISO(1),
          status: "draft",
        },
        {
          sequence_number: 2,
          subject: "Quick follow-up on Invoice INV-2026-101",
          body: "Hi Aarav,\n\nChecking in politely on Invoice INV-2026-101 (₹24,000), which was due earlier this week. Whenever you get a moment, you can pay or share an expected date via the link below.\n\nThanks so much!\nStudio North",
          scheduled_for: daysFromTodayISO(5),
          status: "draft",
        },
        {
          sequence_number: 3,
          subject: "Checking in once more: Invoice INV-2026-101",
          body: "Hi Aarav,\n\nJust floating Invoice INV-2026-101 (₹24,000) back to the top of your inbox in case it got buried. Happy to help if anything is needed on my end to wrap this up.\n\nBest,\nStudio North",
          scheduled_for: daysFromTodayISO(9),
          status: "draft",
        },
      ],
    },
    {
      invoice_number: "INV-2026-102",
      client_name: "Neha Kapoor (PixelCraft)",
      client_email: "neha@pixelcraft.example",
      amount: 18500,
      currency: "INR",
      due_date: daysFromTodayISO(-2),
      upi_id: "studionorth@upi",
      notes: "Brand identity refresh & icon pack delivery.",
      status: "scheduled",
      reminders: [
        {
          sequence_number: 1,
          subject: "Friendly heads-up: Invoice INV-2026-102 due soon",
          body: "Hi Neha,\n\nSharing a quick reminder that Invoice INV-2026-102 for ₹18,500 is coming up on its due date. Thank you for working with me on the refresh!\n\nBest,\nStudio North",
          scheduled_for: daysFromTodayISO(-3),
          status: "sent",
          approved_at: threeDaysAgoIso,
          sent_at: threeDaysAgoIso,
        },
        {
          sequence_number: 2,
          subject: "Follow-up: Invoice INV-2026-102",
          body: "Hi Neha,\n\nHope all is well! Checking in on Invoice INV-2026-102 (₹18,500). Feel free to report payment or share a convenient date below.\n\nThanks,\nStudio North",
          scheduled_for: daysFromTodayISO(2),
          status: "approved",
          approved_at: yesterdayIso,
        },
        {
          sequence_number: 3,
          subject: "Gentle nudge: Invoice INV-2026-102",
          body: "Hi Neha,\n\nOne last polite follow-up on Invoice INV-2026-102 (₹18,500). Let me know if there is anything holding things up on accounts' side.\n\nWarm regards,\nStudio North",
          scheduled_for: daysFromTodayISO(6),
          status: "approved",
          approved_at: yesterdayIso,
        },
      ],
    },
    {
      invoice_number: "INV-2026-103",
      client_name: "Rohan Verma (Northwind Studio)",
      client_email: "rohan@northwind.example",
      amount: 42000,
      currency: "INR",
      due_date: daysFromTodayISO(-4),
      upi_id: "studionorth@upi",
      notes: "Monthly product UI retainer — November cycle.",
      status: "promised",
      promise_date: daysFromTodayISO(4),
      reminders: [
        {
          sequence_number: 1,
          subject: "Friendly reminder: Invoice INV-2026-103",
          body: "Hi Rohan,\n\nHope the launch went great! Just a gentle reminder about Invoice INV-2026-103 for ₹42,000.\n\nCheers,\nStudio North",
          scheduled_for: daysFromTodayISO(-4),
          status: "sent",
          approved_at: threeDaysAgoIso,
          sent_at: threeDaysAgoIso,
        },
        {
          sequence_number: 2,
          subject: "Following up on promised date: INV-2026-103",
          body: "Hi Rohan,\n\nThanks for letting us know the expected payment date for Invoice INV-2026-103 (₹42,000). Just checking in gently after that date passes.\n\nBest,\nStudio North",
          scheduled_for: daysFromTodayISO(5),
          status: "draft",
        },
        {
          sequence_number: 3,
          subject: "Checking in: Invoice INV-2026-103",
          body: "Hi Rohan,\n\nLet us know if you need any updated invoice copy for Invoice INV-2026-103 (₹42,000). Thanks for your help!\n\nWarm regards,\nStudio North",
          scheduled_for: daysFromTodayISO(9),
          status: "draft",
        },
      ],
    },
    {
      invoice_number: "INV-2026-104",
      client_name: "Priya Nair (Brightleaf Media)",
      client_email: "priya@brightleaf.example",
      amount: 12500,
      currency: "INR",
      due_date: daysFromTodayISO(-5),
      upi_id: "studionorth@upi",
      notes: "Social campaign templates (12 slides).",
      status: "payment_reported",
      payment_reported_at: nowIso,
      payment_note: "Paid via GPay — UPI Ref 436198204112",
      reminders: [
        {
          sequence_number: 1,
          subject: "Friendly reminder: Invoice INV-2026-104",
          body: "Hi Priya,\n\nJust a polite reminder that Invoice INV-2026-104 for ₹12,500 is due this week. Thank you!\n\nBest,\nStudio North",
          scheduled_for: daysFromTodayISO(-5),
          status: "sent",
          approved_at: threeDaysAgoIso,
          sent_at: threeDaysAgoIso,
        },
        {
          sequence_number: 2,
          subject: "Follow-up: Invoice INV-2026-104",
          body: "Hi Priya,\n\nChecking in gently on Invoice INV-2026-104 (₹12,500).\n\nThanks,\nStudio North",
          scheduled_for: daysFromTodayISO(1),
          status: "cancelled",
        },
        {
          sequence_number: 3,
          subject: "Checking in: Invoice INV-2026-104",
          body: "Hi Priya,\n\nPolite final check-in regarding Invoice INV-2026-104 (₹12,500).\n\nBest,\nStudio North",
          scheduled_for: daysFromTodayISO(5),
          status: "cancelled",
        },
      ],
    },
  ];
}
