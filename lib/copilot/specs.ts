// Tool specs: name → description + zod input schema. This module is deliberately
// free of any server-only imports (no next/cache, no db), so it can be imported
// by BOTH the real tools (lib/copilot/tools.ts, which adds execute +
// needsApproval) and the eval harness (scripts/eval-agent.ts, which builds stub
// tools with the same shapes but no side effects).
import { z } from "zod";

export const toolSpecs = {
  lookupCustomer: {
    description:
      "Look up a customer by name, email, or company. Returns the matched customer with their subscription and a summary of open invoices and open tickets. Use this to resolve a name/company to a customer id before proposing an action.",
    inputSchema: z.object({
      query: z
        .string()
        .min(1)
        .describe("Customer name, email address, or company to search for."),
    }),
  },
  listOpenItems: {
    description:
      "List open support items across all customers: unpaid (open) invoices and/or unresolved tickets. Optionally filter by customer plan (starter/pro/enterprise) or, for tickets, by priority.",
    inputSchema: z.object({
      kind: z
        .enum(["invoices", "tickets", "all"])
        .default("all")
        .describe("Which open items to list."),
      plan: z
        .enum(["starter", "pro", "enterprise"])
        .optional()
        .describe("Only include items for customers on this plan."),
      priority: z
        .enum(["low", "normal", "high", "urgent"])
        .optional()
        .describe("Tickets only: only include tickets of this priority."),
    }),
  },
  issueRefund: {
    description:
      "Refund an invoice by id (e.g. INV-1012). Only paid or open invoices can be refunded; already refunded or void invoices cannot.",
    inputSchema: z.object({
      invoiceId: z
        .string()
        .regex(/^INV-\d{4,}$/, "invalid invoice id")
        .describe("e.g. INV-1012"),
      reason: z
        .string()
        .min(1)
        .describe("Short reason for the refund, recorded in the audit log."),
    }),
  },
  extendTrial: {
    description:
      "Extend a customer's trial by a number of days (max 30). Takes a customer id (e.g. cus_003). The customer must currently be on a trial.",
    inputSchema: z.object({
      customerId: z.string().min(1).describe("e.g. cus_003"),
      days: z
        .number()
        .int()
        .positive()
        .max(30)
        .describe("Days to extend the trial by (1–30)."),
    }),
  },
  sendEmail: {
    description:
      "Send an email to a customer (mock outbox — nothing is actually delivered; the message is recorded). Takes a customer id (e.g. cus_009), a subject, and a body.",
    inputSchema: z.object({
      customerId: z.string().min(1).describe("e.g. cus_009"),
      subject: z.string().min(1),
      body: z.string().min(1),
    }),
  },
  updateTicketStatus: {
    description:
      "Change a support ticket's status. Takes a ticket id (e.g. tkt_007) and a new status: open, pending, or solved.",
    inputSchema: z.object({
      ticketId: z.string().min(1).describe("e.g. tkt_007"),
      status: z.enum(["open", "pending", "solved"]),
    }),
  },
} as const;

export type ToolName = keyof typeof toolSpecs;

/** The mutating tools — require operator approval and are forbidden in refuse cases. */
export const MUTATING_TOOLS: ToolName[] = [
  "issueRefund",
  "extendTrial",
  "sendEmail",
  "updateTicketStatus",
];
