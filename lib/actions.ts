"use server";

// Server actions for the manual support-ops mutations. Each one validates its
// input with zod, writes the change, and appends an audit_log entry so every
// operator action is traceable on the /audit page.
import { revalidatePath } from "next/cache";
import { db } from "./db";
import { recordAudit } from "./audit";
import { getInvoiceById, getTicketById } from "./queries";
import { invoiceActionSchema, ticketStatusSchema } from "./validation";

// No auth layer in this internal tool; actions are attributed to a fixed operator.
const OPERATOR = "ops@tessera.internal";

export interface ActionResult {
  ok: boolean;
  error?: string;
}

export async function runInvoiceAction(
  formData: FormData,
): Promise<ActionResult> {
  const parsed = invoiceActionSchema.safeParse({
    invoiceId: formData.get("invoiceId"),
    action: formData.get("action"),
  });
  if (!parsed.success) {
    return { ok: false, error: "Invalid request." };
  }
  const { invoiceId, action } = parsed.data;

  const invoice = await getInvoiceById(invoiceId);
  if (!invoice) {
    return { ok: false, error: "Invoice not found." };
  }

  const nextStatus = action === "refund" ? "refunded" : "void";
  if (invoice.status === nextStatus) {
    return { ok: false, error: `Invoice is already ${nextStatus}.` };
  }

  await db.execute({
    sql: "UPDATE invoices SET status = ? WHERE id = ?",
    args: [nextStatus, invoiceId],
  });
  await recordAudit({
    actor: OPERATOR,
    action: `invoice.${action}`,
    entity: "invoice",
    entityId: invoiceId,
    detail: `Invoice ${invoiceId} marked ${nextStatus} (was ${invoice.status}).`,
  });

  revalidatePath("/invoices");
  revalidatePath("/audit");
  revalidatePath(`/customers/${invoice.customerId}`);
  return { ok: true };
}

export async function changeTicketStatus(
  formData: FormData,
): Promise<ActionResult> {
  const parsed = ticketStatusSchema.safeParse({
    ticketId: formData.get("ticketId"),
    status: formData.get("status"),
  });
  if (!parsed.success) {
    return { ok: false, error: "Invalid request." };
  }
  const { ticketId, status } = parsed.data;

  const ticket = await getTicketById(ticketId);
  if (!ticket) {
    return { ok: false, error: "Ticket not found." };
  }
  if (ticket.status === status) {
    return { ok: true };
  }

  await db.execute({
    sql: "UPDATE tickets SET status = ? WHERE id = ?",
    args: [status, ticketId],
  });
  await recordAudit({
    actor: OPERATOR,
    action: "ticket.status_change",
    entity: "ticket",
    entityId: ticketId,
    detail: `Ticket ${ticketId} status changed from ${ticket.status} to ${status}.`,
  });

  revalidatePath("/tickets");
  revalidatePath("/audit");
  revalidatePath(`/customers/${ticket.customerId}`);
  return { ok: true };
}
