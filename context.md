# DueDesk — Project Context

> Source: [problemstatement.txt](docs/problemstatement.txt)

## Overview

**DueDesk** is a payment follow-up assistant for invoices. It separates writing from execution:

- **The user's own Claude** reads an invoice and writes the payment reminder drafts.
- **DueDesk** stores the invoice and drafts, sends reminders after explicit user approval, and tracks the client's response.
- **No AI lives inside DueDesk.**

In short: *Claude does the writing; DueDesk does the remembering, sending, and tracking.*

## Core Objective

Build a small, live web application connected to Claude via **MCP (Model Context Protocol)** that:

1. Creates an invoice record and **three reminder drafts** from a Claude chat.
2. Lets the user **review, edit, and approve** those reminders.
3. **Sends reminders on schedule** and **stops automatically when payment is reported**.

## Target Users

- Freelancers who invoice clients directly.
- Small agencies with no dedicated collections staff.

## Scope of Work

1. **Claude Connection (MCP)**
   - Add invoices (with reminder drafts)
   - List invoices
   - Update invoices
   - Mark invoices as paid
2. **User Dashboard**
   - Review, edit, and approve reminder drafts
   - View the status of each invoice
3. **Client Page**
   - Display invoice details and a **UPI payment link**
   - Accept a **payment report** from the client
   - Accept a **promise-to-pay date** from the client
4. **Reminder Job**
   - Daily scheduled job to send due reminder emails
   - Manual **"send now"** option

## Constraints & Non-Goals

- **No AI inside the app:** Zero AI services or AI API keys in the DueDesk application.
- **Human-in-the-loop approval:** Nothing is ever sent without the user's explicit approval.
- **Reminder limits & tone:** At most **3 reminders per invoice**, and all must be polite.
- **Data isolation:** Each user can see only their own invoices.
- **No automatic payment verification:** Payment reports pause/stop reminders, but the user manually confirms money received.
- **Timebox:** First version built within **24 hours**.

## Expected Deliverables

- Live deployed app URL with a **test login**
- **MCP endpoint link** with setup steps
- Demo video (**5 minutes or less**)

## Success Criteria

- An invoice submitted to Claude appears in DueDesk along with its three reminder drafts.
- Edits made inside the DueDesk dashboard are the exact content the client receives.
- A client payment report stops further reminders from being sent.
- Going from invoice input to an approved reminder schedule takes **under 3 minutes**.

## Core Workflow

```text
User's Claude (reads invoice, drafts 3 polite reminders)
        │
        ▼ (via MCP)
DueDesk App (stores invoice + drafts)
        │
        ▼
User Dashboard (reviews, edits, approves schedule — < 3 min)
        │
        ▼
Reminder Job (daily scheduled emails / manual "send now")
        │
        ▼
Client Page (views invoice + UPI link; reports payment or promise date)
        │
        ├── Payment reported ──▶ Further reminders stop ──▶ User confirms & marks paid
        └── Promise date given ─▶ Tracked as client response
```

## Notes & Unspecified Details

- **Validation status:** The problem statement explicitly notes that DueDesk is a *hypothesis until validated with real freelancers*.
- **Not yet specified in the problem statement:** Tech stack, database, hosting provider, email provider, auth mechanism, MCP transport/auth details, exact reminder cadence defaults, and UPI link fields/format.
