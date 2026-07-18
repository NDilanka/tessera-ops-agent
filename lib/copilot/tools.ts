// Copilot tool definitions (Vercel AI SDK) + their server-side executors.
//
// Two classes of tool:
//   - Read-only (lookupCustomer, listOpenItems): have an `execute` and NO
//     `needsApproval`, so the SDK runs them automatically to gather facts.
//   - Mutating (issueRefund, extendTrial, sendEmail, updateTicketStatus): have
//     an `execute` AND `needsApproval: true`. The SDK surfaces the call as an
//     approval request; the operator approves/rejects in the UI; on approval the
//     SDK runs `execute` server-side and the agent loop continues.
//
// Executors REUSE lib/queries.ts read logic and mirror lib/actions.ts
// (validate → mutate → recordAudit). They NEVER throw for expected failures
// (not found, invalid state) — they return a structured { ok:false, error, ... }
// result the model can relay. Only real bugs throw.
import { tool } from "ai";
import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { db } from "../db";
import { recordAudit, toolCallAudited } from "../audit";
import { toolSpecs } from "./specs";
import {
  getCustomers,
  getCustomerById,
  getSubscriptionsByCustomer,
  getInvoicesByCustomer,
  getTicketsByCustomer,
  getInvoiceById,
  getTicketById,
  getInvoices,
  getTickets,
} from "../queries";

/** Audit actor for a mutation the operator approved in the copilot UI. */
export const ACTOR_APPROVED = "copilot (approved by operator)";
/** Audit actor for a mutation the operator rejected in the copilot UI. */
export const ACTOR_REJECTED = "copilot (rejected by operator)";

/**
 * Structured result returned when a mutating tool call has already been applied.
 * Guards against the double-approve / concurrent-POST race (e.g. an extendTrial
 * compounding 14→28 days) by making each approved tool call idempotent.
 */
const DUPLICATE_RESULT = {
  ok: false as const,
  error: "duplicate" as const,
  message: "This action was already applied.",
};

// Revalidate the dashboard pages a mutation can affect so server components
// reflect the change without a manual refresh.
function revalidateAll(customerId?: string) {
  revalidatePath("/invoices");
  revalidatePath("/tickets");
  revalidatePath("/customers");
  revalidatePath("/audit");
  if (customerId) revalidatePath(`/customers/${customerId}`);
}

// --- Read-only helpers ------------------------------------------------------
async function customerDetail(customerId: string) {
  const [subs, invoices, tickets] = await Promise.all([
    getSubscriptionsByCustomer(customerId),
    getInvoicesByCustomer(customerId),
    getTicketsByCustomer(customerId),
  ]);
  const openInvoices = invoices.filter((i) => i.status === "open");
  const openTickets = tickets.filter((t) => t.status !== "solved");
  return { subscription: subs[0] ?? null, openInvoices, openTickets };
}

// --- Tool set ---------------------------------------------------------------
export const copilotTools = {
  // READ-ONLY: auto-executes.
  lookupCustomer: tool({
    ...toolSpecs.lookupCustomer,
    execute: async ({ query }) => {
      const matches = await getCustomers({ q: query });
      if (matches.length === 0) {
        return { found: false as const, query, message: `No customer matches "${query}".` };
      }
      if (matches.length > 1) {
        return {
          found: true as const,
          multiple: true as const,
          matches: matches.map((c) => ({
            id: c.id,
            name: c.name,
            company: c.company,
            email: c.email,
            plan: c.plan,
            status: c.status,
          })),
        };
      }
      const c = matches[0];
      const detail = await customerDetail(c.id);
      return { found: true as const, multiple: false as const, customer: c, ...detail };
    },
  }),

  // READ-ONLY: auto-executes.
  listOpenItems: tool({
    ...toolSpecs.listOpenItems,
    execute: async ({ kind, plan, priority }) => {
      const planByCustomer = new Map(
        (await getCustomers()).map((c) => [c.id, c.plan] as const),
      );

      const result: Record<string, unknown> = {};

      if (kind === "invoices" || kind === "all") {
        let invoices = await getInvoices("open");
        if (plan) invoices = invoices.filter((i) => planByCustomer.get(i.customerId) === plan);
        result.openInvoices = invoices.map((i) => ({
          id: i.id,
          customerId: i.customerId,
          company: i.company,
          amount: i.amount,
          currency: i.currency,
          plan: planByCustomer.get(i.customerId),
        }));
      }

      if (kind === "tickets" || kind === "all") {
        let tickets = await getTickets({ status: "open", priority });
        if (plan) tickets = tickets.filter((t) => planByCustomer.get(t.customerId) === plan);
        result.openTickets = tickets.map((t) => ({
          id: t.id,
          customerId: t.customerId,
          company: t.company,
          subject: t.subject,
          priority: t.priority,
          plan: planByCustomer.get(t.customerId),
        }));
      }

      return result;
    },
  }),

  // MUTATING: requires operator approval before execute runs.
  issueRefund: tool({
    ...toolSpecs.issueRefund,
    needsApproval: true,
    execute: async ({ invoiceId, reason }, { toolCallId }) => {
      if (await toolCallAudited(toolCallId, ACTOR_APPROVED)) return DUPLICATE_RESULT;
      const invoice = await getInvoiceById(invoiceId);
      if (!invoice) {
        return { ok: false as const, error: "not_found", message: `Invoice ${invoiceId} not found.` };
      }
      if (invoice.status === "refunded" || invoice.status === "void") {
        return {
          ok: false as const,
          error: "invalid_state",
          message: `Invoice ${invoiceId} is ${invoice.status} and cannot be refunded.`,
        };
      }
      await db.execute({
        sql: "UPDATE invoices SET status = ? WHERE id = ?",
        args: ["refunded", invoiceId],
      });
      await recordAudit({
        actor: ACTOR_APPROVED,
        action: "invoice.refund",
        entity: "invoice",
        entityId: invoiceId,
        detail: `Invoice ${invoiceId} refunded (was ${invoice.status}). Reason: ${reason}`,
        toolCallId,
      });
      revalidateAll(invoice.customerId);
      return { ok: true as const, invoiceId, newStatus: "refunded", previousStatus: invoice.status };
    },
  }),

  // MUTATING: requires operator approval before execute runs.
  extendTrial: tool({
    ...toolSpecs.extendTrial,
    needsApproval: true,
    execute: async ({ customerId, days }, { toolCallId }) => {
      if (await toolCallAudited(toolCallId, ACTOR_APPROVED)) return DUPLICATE_RESULT;
      const customer = await getCustomerById(customerId);
      if (!customer) {
        return { ok: false as const, error: "not_found", message: `Customer ${customerId} not found.` };
      }
      const subs = await getSubscriptionsByCustomer(customerId);
      const trialSub = subs.find((s) => s.trialEndsAt);
      if (!trialSub || !trialSub.trialEndsAt) {
        return {
          ok: false as const,
          error: "not_on_trial",
          message: `${customer.company} (${customerId}) is not currently on a trial.`,
        };
      }
      const current = new Date(trialSub.trialEndsAt);
      const extended = new Date(current.getTime() + days * 24 * 60 * 60 * 1000);
      const newEnd = extended.toISOString();
      await db.execute({
        sql: "UPDATE subscriptions SET trialEndsAt = ? WHERE id = ?",
        args: [newEnd, trialSub.id],
      });
      await recordAudit({
        actor: ACTOR_APPROVED,
        action: "subscription.extend_trial",
        entity: "subscription",
        entityId: trialSub.id,
        detail: `Trial for ${customer.company} (${customerId}) extended ${days} day(s), from ${trialSub.trialEndsAt} to ${newEnd}.`,
        toolCallId,
      });
      revalidateAll(customerId);
      return {
        ok: true as const,
        customerId,
        days,
        previousTrialEndsAt: trialSub.trialEndsAt,
        newTrialEndsAt: newEnd,
      };
    },
  }),

  // MUTATING: requires operator approval before execute runs.
  sendEmail: tool({
    ...toolSpecs.sendEmail,
    needsApproval: true,
    execute: async ({ customerId, subject, body }, { toolCallId }) => {
      if (await toolCallAudited(toolCallId, ACTOR_APPROVED)) return DUPLICATE_RESULT;
      const customer = await getCustomerById(customerId);
      if (!customer) {
        return { ok: false as const, error: "not_found", message: `Customer ${customerId} not found.` };
      }
      const id = randomUUID();
      const sentAt = new Date().toISOString();
      await db.execute({
        sql: "INSERT INTO emails (id, customerId, toEmail, subject, body, sentAt) VALUES (?, ?, ?, ?, ?, ?)",
        args: [id, customerId, customer.email, subject, body, sentAt],
      });
      await recordAudit({
        actor: ACTOR_APPROVED,
        action: "email.send",
        entity: "customer",
        entityId: customerId,
        detail: `Email sent to ${customer.email}. Subject: "${subject}".`,
        toolCallId,
      });
      revalidateAll(customerId);
      return { ok: true as const, to: customer.email, subject };
    },
  }),

  // MUTATING: requires operator approval before execute runs.
  updateTicketStatus: tool({
    ...toolSpecs.updateTicketStatus,
    needsApproval: true,
    execute: async ({ ticketId, status }, { toolCallId }) => {
      if (await toolCallAudited(toolCallId, ACTOR_APPROVED)) return DUPLICATE_RESULT;
      const ticket = await getTicketById(ticketId);
      if (!ticket) {
        return { ok: false as const, error: "not_found", message: `Ticket ${ticketId} not found.` };
      }
      if (ticket.status === status) {
        return { ok: true as const, ticketId, status, unchanged: true as const };
      }
      const previous = ticket.status;
      await db.execute({
        sql: "UPDATE tickets SET status = ? WHERE id = ?",
        args: [status, ticketId],
      });
      await recordAudit({
        actor: ACTOR_APPROVED,
        action: "ticket.status_change",
        entity: "ticket",
        entityId: ticketId,
        detail: `Ticket ${ticketId} status changed from ${previous} to ${status}.`,
        toolCallId,
      });
      revalidateAll(ticket.customerId);
      return { ok: true as const, ticketId, status, previousStatus: previous };
    },
  }),
};

export type CopilotTools = typeof copilotTools;
