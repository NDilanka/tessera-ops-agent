// Row types mirroring the database schema (lib/schema.ts). Every column comes
// back from libSQL as a plain value; these interfaces describe the shape after
// a row has been read.

export type Plan = "starter" | "pro" | "enterprise";
export type CustomerStatus = "active" | "trial" | "churned";
export type SubscriptionStatus = "active" | "past_due" | "canceled";
export type InvoiceStatus = "paid" | "open" | "refunded" | "void";
export type TicketStatus = "open" | "pending" | "solved";
export type TicketPriority = "low" | "normal" | "high" | "urgent";

export interface Customer {
  id: string;
  name: string;
  email: string;
  company: string;
  plan: Plan;
  status: CustomerStatus;
  createdAt: string;
}

export interface Subscription {
  id: string;
  customerId: string;
  plan: Plan;
  status: SubscriptionStatus;
  mrr: number;
  renewsAt: string;
  trialEndsAt: string | null;
}

export interface Invoice {
  id: string;
  customerId: string;
  amount: number;
  currency: string;
  status: InvoiceStatus;
  issuedAt: string;
}

export interface Ticket {
  id: string;
  customerId: string;
  subject: string;
  status: TicketStatus;
  priority: TicketPriority;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actor: string;
  action: string;
  entity: string;
  entityId: string;
  detail: string;
  createdAt: string;
}
