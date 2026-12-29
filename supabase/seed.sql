-- Optional sample data for verifying dashboard editing, approval, and per-user isolation.
-- 1. Sign up via /login (e.g. demo@duedesk.app), OR just click "Load sample data" inside /dashboard.
-- 2. If using SQL Editor, replace the email below and run this script.

DO $$
DECLARE
  target_user_id uuid;
  inv_1 uuid;
  inv_2 uuid;
  inv_3 uuid;
  inv_4 uuid;
BEGIN
  SELECT id INTO target_user_id
  FROM auth.users
  WHERE email = 'demo@duedesk.app'
  LIMIT 1;

  IF target_user_id IS NULL THEN
    RAISE NOTICE 'No auth.users row found for demo@duedesk.app. Sign up first, then re-run.';
    RETURN;
  END IF;

  INSERT INTO public.profiles (id, business_name, reply_to_email, default_upi_id)
  VALUES (target_user_id, 'Studio North', 'demo@duedesk.app', 'studionorth@upi')
  ON CONFLICT (id) DO UPDATE
    SET business_name = EXCLUDED.business_name,
        default_upi_id = EXCLUDED.default_upi_id;

  -- 1. Draft invoice with 3 polite drafts waiting for approval
  IF NOT EXISTS (
    SELECT 1 FROM public.invoices WHERE user_id = target_user_id AND invoice_number = 'INV-2026-101'
  ) THEN
    INSERT INTO public.invoices (
      user_id, invoice_number, client_name, client_email, amount, currency, due_date, upi_id, notes, status
    )
    VALUES (
      target_user_id, 'INV-2026-101', 'Aarav Mehta (Acme Labs)', 'aarav@acmelabs.example', 24000.00, 'INR',
      current_date + 2, 'studionorth@upi', 'Q4 landing page design & responsive handoff.', 'draft'
    )
    RETURNING id INTO inv_1;

    INSERT INTO public.reminders (invoice_id, user_id, sequence_number, subject, body, scheduled_for, status)
    VALUES
      (inv_1, target_user_id, 1, 'Gentle reminder: Invoice INV-2026-101 due in 2 days', 'Hi Aarav, just a friendly note that Invoice INV-2026-101 for INR 24,000 is due in two days. Thank you!', current_date + 1, 'draft'),
      (inv_1, target_user_id, 2, 'Quick follow-up on Invoice INV-2026-101', 'Hi Aarav, checking in politely on Invoice INV-2026-101. Please let me know if you need any details.', current_date + 5, 'draft'),
      (inv_1, target_user_id, 3, 'Checking in once more: Invoice INV-2026-101', 'Hi Aarav, wanted to kindly follow up once more on Invoice INV-2026-101. Appreciate your help!', current_date + 9, 'draft');
  END IF;

  -- 2. Scheduled invoice (1 sent, 2 approved)
  IF NOT EXISTS (
    SELECT 1 FROM public.invoices WHERE user_id = target_user_id AND invoice_number = 'INV-2026-102'
  ) THEN
    INSERT INTO public.invoices (
      user_id, invoice_number, client_name, client_email, amount, currency, due_date, upi_id, notes, status
    )
    VALUES (
      target_user_id, 'INV-2026-102', 'Neha Kapoor (PixelCraft)', 'neha@pixelcraft.example', 18500.00, 'INR',
      current_date - 2, 'studionorth@upi', 'Brand identity refresh & icon pack delivery.', 'scheduled'
    )
    RETURNING id INTO inv_2;

    INSERT INTO public.reminders (invoice_id, user_id, sequence_number, subject, body, scheduled_for, status, approved_at, sent_at)
    VALUES
      (inv_2, target_user_id, 1, 'Friendly heads-up: Invoice INV-2026-102 due soon', 'Hi Neha, sharing a quick reminder that Invoice INV-2026-102 for INR 18,500 is due soon.', current_date - 3, 'sent', now() - interval '3 days', now() - interval '3 days'),
      (inv_2, target_user_id, 2, 'Follow-up: Invoice INV-2026-102', 'Hi Neha, checking in politely on Invoice INV-2026-102 (INR 18,500).', current_date + 2, 'approved', now() - interval '1 day', NULL),
      (inv_2, target_user_id, 3, 'Gentle nudge: Invoice INV-2026-102', 'Hi Neha, one last polite follow-up on Invoice INV-2026-102 (INR 18,500).', current_date + 6, 'approved', now() - interval '1 day', NULL);
  END IF;

  -- 3. Promise date received from client
  IF NOT EXISTS (
    SELECT 1 FROM public.invoices WHERE user_id = target_user_id AND invoice_number = 'INV-2026-103'
  ) THEN
    INSERT INTO public.invoices (
      user_id, invoice_number, client_name, client_email, amount, currency, due_date, upi_id, notes, status, promise_date
    )
    VALUES (
      target_user_id, 'INV-2026-103', 'Rohan Verma (Northwind Studio)', 'rohan@northwind.example', 42000.00, 'INR',
      current_date - 4, 'studionorth@upi', 'Monthly product UI retainer.', 'promised', current_date + 4
    )
    RETURNING id INTO inv_3;

    INSERT INTO public.reminders (invoice_id, user_id, sequence_number, subject, body, scheduled_for, status, approved_at, sent_at)
    VALUES
      (inv_3, target_user_id, 1, 'Friendly reminder: Invoice INV-2026-103', 'Hi Rohan, just a gentle reminder about Invoice INV-2026-103 for INR 42,000.', current_date - 4, 'sent', now() - interval '3 days', now() - interval '3 days'),
      (inv_3, target_user_id, 2, 'Following up on promised date: INV-2026-103', 'Hi Rohan, checking in gently on Invoice INV-2026-103 (INR 42,000).', current_date + 5, 'draft', NULL, NULL),
      (inv_3, target_user_id, 3, 'Checking in: Invoice INV-2026-103', 'Hi Rohan, let us know if you need an updated copy for Invoice INV-2026-103.', current_date + 9, 'draft', NULL, NULL);

    INSERT INTO public.client_events (invoice_id, event_type, payload)
    VALUES (inv_3, 'promise_date', jsonb_build_object('promise_date', (current_date + 4)::text, 'note', 'Processing with Friday payout run.'));
  END IF;

  -- 4. Payment reported by client (remaining reminders cancelled, awaiting manual confirmation)
  IF NOT EXISTS (
    SELECT 1 FROM public.invoices WHERE user_id = target_user_id AND invoice_number = 'INV-2026-104'
  ) THEN
    INSERT INTO public.invoices (
      user_id, invoice_number, client_name, client_email, amount, currency, due_date, upi_id, notes, status, payment_reported_at, payment_note
    )
    VALUES (
      target_user_id, 'INV-2026-104', 'Priya Nair (Brightleaf Media)', 'priya@brightleaf.example', 12500.00, 'INR',
      current_date - 5, 'studionorth@upi', 'Social campaign templates (12 slides).', 'payment_reported', now(), 'Paid via GPay — UPI Ref 436198204112'
    )
    RETURNING id INTO inv_4;

    INSERT INTO public.reminders (invoice_id, user_id, sequence_number, subject, body, scheduled_for, status, approved_at, sent_at)
    VALUES
      (inv_4, target_user_id, 1, 'Friendly reminder: Invoice INV-2026-104', 'Hi Priya, polite reminder that Invoice INV-2026-104 for INR 12,500 is due this week.', current_date - 5, 'sent', now() - interval '3 days', now() - interval '3 days'),
      (inv_4, target_user_id, 2, 'Follow-up: Invoice INV-2026-104', 'Hi Priya, checking in gently on Invoice INV-2026-104.', current_date + 1, 'cancelled', NULL, NULL),
      (inv_4, target_user_id, 3, 'Checking in: Invoice INV-2026-104', 'Hi Priya, polite final check-in on Invoice INV-2026-104.', current_date + 5, 'cancelled', NULL, NULL);

    INSERT INTO public.client_events (invoice_id, event_type, payload)
    VALUES (inv_4, 'payment_reported', jsonb_build_object('note', 'Paid via GPay — UPI Ref 436198204112'));
  END IF;
END $$;
