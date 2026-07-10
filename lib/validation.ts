// Zod schemas guarding the mutation boundary. Server actions parse their raw
// FormData through these before touching the database.
import { z } from "zod";

export const invoiceActionSchema = z.object({
  invoiceId: z.string().regex(/^INV-\d{4,}$/, "invalid invoice id"),
  // Only the two manual invoice actions supported in stage 1.
  action: z.enum(["refund", "void"]),
});
export type InvoiceAction = z.infer<typeof invoiceActionSchema>;

export const ticketStatusSchema = z.object({
  ticketId: z.string().min(1),
  status: z.enum(["open", "pending", "solved"]),
});
export type TicketStatusChange = z.infer<typeof ticketStatusSchema>;
