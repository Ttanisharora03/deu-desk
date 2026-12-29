"use client";

import { deleteInvoice } from "@/app/invoices/actions";
import { SubmitButton } from "@/components/submit-button";

interface DeleteInvoiceButtonProps {
  invoiceId: string;
  invoiceNumber: string;
}

export function DeleteInvoiceButton({
  invoiceId,
  invoiceNumber,
}: DeleteInvoiceButtonProps) {
  const action = deleteInvoice.bind(null, invoiceId);

  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (
          !window.confirm(
            `Delete invoice ${invoiceNumber} and all of its reminders? This cannot be undone.`
          )
        ) {
          event.preventDefault();
        }
      }}
    >
      <SubmitButton
        pendingText="Deleting..."
        className="rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-medium text-red-700 transition hover:bg-red-50"
      >
        Delete invoice
      </SubmitButton>
    </form>
  );
}
