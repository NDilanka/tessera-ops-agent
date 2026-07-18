import type {
  Plan,
  CustomerStatus,
  SubscriptionStatus,
  InvoiceStatus,
  TicketStatus,
  TicketPriority,
} from "@/lib/types";

type Tone = "green" | "blue" | "gray" | "amber" | "red";

// Map the app's semantic tones onto the ios26.css system badge palette
// (`.badge` + `.badge-*`). `amber` maps to the system orange tone; `blue` is the
// app's accent tone and resolves to the unified petrol accent (`.badge-tint`).
const TONE_CLASS: Record<Tone, string> = {
  green: "badge-green",
  blue: "badge-tint",
  gray: "badge-gray",
  amber: "badge-orange",
  red: "badge-red",
};

export function Badge({
  tone,
  children,
}: {
  tone: Tone;
  children: React.ReactNode;
}) {
  return (
    <span className={`badge ${TONE_CLASS[tone]}`} style={{ textTransform: "capitalize" }}>
      {children}
    </span>
  );
}

const PLAN_TONE: Record<Plan, Tone> = {
  starter: "gray",
  pro: "blue",
  enterprise: "blue",
};
export function PlanBadge({ plan }: { plan: Plan }) {
  return <Badge tone={PLAN_TONE[plan]}>{plan}</Badge>;
}

const CUSTOMER_STATUS_TONE: Record<CustomerStatus, Tone> = {
  active: "green",
  trial: "amber",
  churned: "gray",
};
export function CustomerStatusBadge({ status }: { status: CustomerStatus }) {
  return <Badge tone={CUSTOMER_STATUS_TONE[status]}>{status}</Badge>;
}

const SUB_STATUS_TONE: Record<SubscriptionStatus, Tone> = {
  active: "green",
  past_due: "amber",
  canceled: "gray",
};
export function SubscriptionStatusBadge({
  status,
}: {
  status: SubscriptionStatus;
}) {
  return <Badge tone={SUB_STATUS_TONE[status]}>{status.replace("_", " ")}</Badge>;
}

const INVOICE_STATUS_TONE: Record<InvoiceStatus, Tone> = {
  paid: "green",
  open: "blue",
  // Refunded is a terminal, inert state, so it reads gray; void stays gray too.
  refunded: "gray",
  void: "gray",
};
export function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  return <Badge tone={INVOICE_STATUS_TONE[status]}>{status}</Badge>;
}

const TICKET_STATUS_TONE: Record<TicketStatus, Tone> = {
  open: "blue",
  pending: "amber",
  solved: "green",
};
export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  return <Badge tone={TICKET_STATUS_TONE[status]}>{status}</Badge>;
}

const PRIORITY_TONE: Record<TicketPriority, Tone> = {
  low: "gray",
  normal: "blue",
  high: "amber",
  urgent: "red",
};
export function PriorityBadge({ priority }: { priority: TicketPriority }) {
  return <Badge tone={PRIORITY_TONE[priority]}>{priority}</Badge>;
}
