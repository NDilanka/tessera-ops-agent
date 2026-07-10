// Deterministic seed for the Tessera support-ops database.
//
// Run with `npm run seed`. Drops and recreates every table, then inserts a
// fixed, hand-written dataset so the dashboard always looks the same. The
// audit_log is intentionally left empty at seed time — the UI renders it and
// manual operator actions append to it at runtime.
//
// Scripts use RELATIVE imports with `.js` extensions because tsx runs them
// outside the Next.js/tsconfig path resolution.
import { db } from "../lib/db.js";
import { SCHEMA_STATEMENTS, TABLE_NAMES } from "../lib/schema.js";
import type {
  Customer,
  Subscription,
  Invoice,
  Ticket,
} from "../lib/types.js";

// --- Customers (15) ---------------------------------------------------------
const customers: Customer[] = [
  { id: "cus_001", name: "Amara Okafor",   email: "amara@northwind.co",      company: "Northwind Trading",   plan: "enterprise", status: "active",  createdAt: "2024-02-11T09:14:00Z" },
  { id: "cus_002", name: "Ben Carter",     email: "ben@brightloop.io",       company: "Brightloop",          plan: "pro",        status: "active",  createdAt: "2024-05-03T14:22:00Z" },
  { id: "cus_003", name: "Chloe Martins",  email: "chloe@paperkite.com",     company: "Paperkite Studio",    plan: "starter",    status: "trial",   createdAt: "2026-06-28T11:05:00Z" },
  { id: "cus_004", name: "Dev Patel",      email: "dev@quanta.dev",          company: "Quanta Labs",         plan: "pro",        status: "active",  createdAt: "2023-11-19T08:40:00Z" },
  { id: "cus_005", name: "Elena Rossi",    email: "elena@fontana.it",        company: "Fontana SRL",         plan: "enterprise", status: "active",  createdAt: "2023-08-07T16:30:00Z" },
  { id: "cus_006", name: "Farid Haddad",   email: "farid@cedarworks.com",    company: "Cedarworks",          plan: "starter",    status: "churned", createdAt: "2024-01-22T10:12:00Z" },
  { id: "cus_007", name: "Grace Lin",      email: "grace@meridian.hk",       company: "Meridian Group",      plan: "pro",        status: "active",  createdAt: "2024-09-14T03:55:00Z" },
  { id: "cus_008", name: "Hassan Ali",     email: "hassan@dunes.sa",         company: "Dunes Digital",       plan: "starter",    status: "trial",   createdAt: "2026-07-01T07:20:00Z" },
  { id: "cus_009", name: "Ingrid Sorensen",email: "ingrid@fjordly.no",       company: "Fjordly",             plan: "pro",        status: "churned", createdAt: "2023-06-30T12:00:00Z" },
  { id: "cus_010", name: "Jamal Wright",   email: "jamal@atlasfreight.com",  company: "Atlas Freight",       plan: "enterprise", status: "active",  createdAt: "2023-03-18T15:45:00Z" },
  { id: "cus_011", name: "Keiko Tanaka",   email: "keiko@sakura-labs.jp",    company: "Sakura Labs",         plan: "pro",        status: "active",  createdAt: "2024-12-02T22:10:00Z" },
  { id: "cus_012", name: "Liam Byrne",     email: "liam@shamrock.ie",        company: "Shamrock Retail",     plan: "starter",    status: "active",  createdAt: "2025-02-27T09:33:00Z" },
  { id: "cus_013", name: "Mia Novak",      email: "mia@velodrome.cz",        company: "Velodrome",           plan: "pro",        status: "trial",   createdAt: "2026-06-19T13:48:00Z" },
  { id: "cus_014", name: "Noah Feld",      email: "noah@granite.de",         company: "Granite Systems",     plan: "enterprise", status: "active",  createdAt: "2023-10-25T18:05:00Z" },
  { id: "cus_015", name: "Olivia Santos",  email: "olivia@corais.br",        company: "Corais",              plan: "starter",    status: "churned", createdAt: "2024-04-09T06:27:00Z" },
];

// --- Subscriptions (15, one per customer) -----------------------------------
const subscriptions: Subscription[] = [
  { id: "sub_001", customerId: "cus_001", plan: "enterprise", status: "active",   mrr: 1200, renewsAt: "2026-08-11T00:00:00Z", trialEndsAt: null },
  { id: "sub_002", customerId: "cus_002", plan: "pro",        status: "active",   mrr: 199,  renewsAt: "2026-08-03T00:00:00Z", trialEndsAt: null },
  { id: "sub_003", customerId: "cus_003", plan: "starter",    status: "active",   mrr: 49,   renewsAt: "2026-07-28T00:00:00Z", trialEndsAt: "2026-07-12T00:00:00Z" },
  { id: "sub_004", customerId: "cus_004", plan: "pro",        status: "active",   mrr: 199,  renewsAt: "2026-07-19T00:00:00Z", trialEndsAt: null },
  { id: "sub_005", customerId: "cus_005", plan: "enterprise", status: "active",   mrr: 1500, renewsAt: "2026-08-07T00:00:00Z", trialEndsAt: null },
  { id: "sub_006", customerId: "cus_006", plan: "starter",    status: "canceled", mrr: 0,    renewsAt: "2025-01-22T00:00:00Z", trialEndsAt: null },
  { id: "sub_007", customerId: "cus_007", plan: "pro",        status: "active",   mrr: 199,  renewsAt: "2026-08-14T00:00:00Z", trialEndsAt: null },
  { id: "sub_008", customerId: "cus_008", plan: "starter",    status: "active",   mrr: 49,   renewsAt: "2026-07-31T00:00:00Z", trialEndsAt: "2026-07-15T00:00:00Z" },
  { id: "sub_009", customerId: "cus_009", plan: "pro",        status: "canceled", mrr: 0,    renewsAt: "2025-07-30T00:00:00Z", trialEndsAt: null },
  { id: "sub_010", customerId: "cus_010", plan: "enterprise", status: "active",   mrr: 2400, renewsAt: "2026-09-18T00:00:00Z", trialEndsAt: null },
  { id: "sub_011", customerId: "cus_011", plan: "pro",        status: "past_due", mrr: 199,  renewsAt: "2026-07-02T00:00:00Z", trialEndsAt: null },
  { id: "sub_012", customerId: "cus_012", plan: "starter",    status: "active",   mrr: 49,   renewsAt: "2026-07-27T00:00:00Z", trialEndsAt: null },
  { id: "sub_013", customerId: "cus_013", plan: "pro",        status: "active",   mrr: 199,  renewsAt: "2026-07-19T00:00:00Z", trialEndsAt: "2026-07-19T00:00:00Z" },
  { id: "sub_014", customerId: "cus_014", plan: "enterprise", status: "active",   mrr: 1800, renewsAt: "2026-08-25T00:00:00Z", trialEndsAt: null },
  { id: "sub_015", customerId: "cus_015", plan: "starter",    status: "canceled", mrr: 0,    renewsAt: "2025-04-09T00:00:00Z", trialEndsAt: null },
];

// --- Invoices (25) ----------------------------------------------------------
const invoices: Invoice[] = [
  { id: "INV-1001", customerId: "cus_001", amount: 1200, currency: "USD", status: "paid",     issuedAt: "2026-06-11T00:00:00Z" },
  { id: "INV-1002", customerId: "cus_001", amount: 1200, currency: "USD", status: "paid",     issuedAt: "2026-05-11T00:00:00Z" },
  { id: "INV-1003", customerId: "cus_002", amount: 199,  currency: "USD", status: "paid",     issuedAt: "2026-06-03T00:00:00Z" },
  { id: "INV-1004", customerId: "cus_002", amount: 199,  currency: "USD", status: "open",     issuedAt: "2026-07-03T00:00:00Z" },
  { id: "INV-1005", customerId: "cus_004", amount: 199,  currency: "USD", status: "paid",     issuedAt: "2026-06-19T00:00:00Z" },
  { id: "INV-1006", customerId: "cus_004", amount: 199,  currency: "USD", status: "refunded", issuedAt: "2026-05-19T00:00:00Z" },
  { id: "INV-1007", customerId: "cus_005", amount: 1500, currency: "EUR", status: "paid",     issuedAt: "2026-06-07T00:00:00Z" },
  { id: "INV-1008", customerId: "cus_005", amount: 1500, currency: "EUR", status: "paid",     issuedAt: "2026-05-07T00:00:00Z" },
  { id: "INV-1009", customerId: "cus_006", amount: 49,   currency: "USD", status: "void",     issuedAt: "2024-12-22T00:00:00Z" },
  { id: "INV-1010", customerId: "cus_007", amount: 199,  currency: "HKD", status: "paid",     issuedAt: "2026-06-14T00:00:00Z" },
  { id: "INV-1011", customerId: "cus_007", amount: 199,  currency: "HKD", status: "open",     issuedAt: "2026-07-14T00:00:00Z" },
  { id: "INV-1012", customerId: "cus_009", amount: 199,  currency: "USD", status: "refunded", issuedAt: "2025-06-30T00:00:00Z" },
  { id: "INV-1013", customerId: "cus_010", amount: 2400, currency: "USD", status: "paid",     issuedAt: "2026-06-18T00:00:00Z" },
  { id: "INV-1014", customerId: "cus_010", amount: 2400, currency: "USD", status: "paid",     issuedAt: "2026-05-18T00:00:00Z" },
  { id: "INV-1015", customerId: "cus_010", amount: 2400, currency: "USD", status: "open",     issuedAt: "2026-07-18T00:00:00Z" },
  { id: "INV-1016", customerId: "cus_011", amount: 199,  currency: "JPY", status: "open",     issuedAt: "2026-07-02T00:00:00Z" },
  { id: "INV-1017", customerId: "cus_011", amount: 199,  currency: "JPY", status: "paid",     issuedAt: "2026-06-02T00:00:00Z" },
  { id: "INV-1018", customerId: "cus_012", amount: 49,   currency: "EUR", status: "paid",     issuedAt: "2026-06-27T00:00:00Z" },
  { id: "INV-1019", customerId: "cus_014", amount: 1800, currency: "EUR", status: "paid",     issuedAt: "2026-06-25T00:00:00Z" },
  { id: "INV-1020", customerId: "cus_014", amount: 1800, currency: "EUR", status: "paid",     issuedAt: "2026-05-25T00:00:00Z" },
  { id: "INV-1021", customerId: "cus_014", amount: 1800, currency: "EUR", status: "open",     issuedAt: "2026-07-25T00:00:00Z" },
  { id: "INV-1022", customerId: "cus_015", amount: 49,   currency: "BRL", status: "void",     issuedAt: "2025-03-09T00:00:00Z" },
  { id: "INV-1023", customerId: "cus_001", amount: 1200, currency: "USD", status: "open",     issuedAt: "2026-07-11T00:00:00Z" },
  { id: "INV-1024", customerId: "cus_005", amount: 300,  currency: "EUR", status: "refunded", issuedAt: "2026-04-07T00:00:00Z" },
  { id: "INV-1025", customerId: "cus_013", amount: 199,  currency: "USD", status: "open",     issuedAt: "2026-07-05T00:00:00Z" },
];

// --- Tickets (20) -----------------------------------------------------------
const tickets: Ticket[] = [
  { id: "tkt_001", customerId: "cus_001", subject: "SSO login loop after SAML update",           status: "open",    priority: "urgent", createdAt: "2026-07-09T08:12:00Z" },
  { id: "tkt_002", customerId: "cus_002", subject: "Export to CSV truncates long fields",         status: "pending", priority: "normal", createdAt: "2026-07-08T15:40:00Z" },
  { id: "tkt_003", customerId: "cus_003", subject: "How do I invite teammates on trial?",         status: "solved",  priority: "low",    createdAt: "2026-06-29T09:05:00Z" },
  { id: "tkt_004", customerId: "cus_004", subject: "API rate limit hit on webhook retries",       status: "open",    priority: "high",   createdAt: "2026-07-07T11:22:00Z" },
  { id: "tkt_005", customerId: "cus_005", subject: "Invoice INV-1024 refund not reflected",       status: "pending", priority: "high",   createdAt: "2026-07-06T13:10:00Z" },
  { id: "tkt_006", customerId: "cus_007", subject: "Custom domain SSL certificate pending",       status: "open",    priority: "normal", createdAt: "2026-07-05T04:30:00Z" },
  { id: "tkt_007", customerId: "cus_008", subject: "Trial extension request",                     status: "open",    priority: "normal", createdAt: "2026-07-03T07:45:00Z" },
  { id: "tkt_008", customerId: "cus_010", subject: "Bulk user import fails at row 2,000",         status: "pending", priority: "high",   createdAt: "2026-07-02T17:55:00Z" },
  { id: "tkt_009", customerId: "cus_011", subject: "Payment failed — card declined",              status: "open",    priority: "urgent", createdAt: "2026-07-02T02:18:00Z" },
  { id: "tkt_010", customerId: "cus_002", subject: "Dark mode toggle not persisting",             status: "solved",  priority: "low",    createdAt: "2026-06-24T19:02:00Z" },
  { id: "tkt_011", customerId: "cus_004", subject: "Webhook signature verification docs unclear", status: "solved",  priority: "normal", createdAt: "2026-06-21T10:40:00Z" },
  { id: "tkt_012", customerId: "cus_012", subject: "Cannot change account owner",                 status: "pending", priority: "normal", createdAt: "2026-07-04T12:15:00Z" },
  { id: "tkt_013", customerId: "cus_013", subject: "Onboarding checklist stuck at 80%",           status: "open",    priority: "low",    createdAt: "2026-07-01T16:33:00Z" },
  { id: "tkt_014", customerId: "cus_014", subject: "Audit log export for compliance review",      status: "pending", priority: "high",   createdAt: "2026-06-30T08:50:00Z" },
  { id: "tkt_015", customerId: "cus_001", subject: "Add IP allowlist to workspace",               status: "open",    priority: "high",   createdAt: "2026-06-28T22:05:00Z" },
  { id: "tkt_016", customerId: "cus_005", subject: "Localize dashboard to Italian",               status: "solved",  priority: "low",    createdAt: "2026-06-18T09:20:00Z" },
  { id: "tkt_017", customerId: "cus_007", subject: "2FA reset for offboarded admin",              status: "solved",  priority: "urgent", createdAt: "2026-06-15T05:12:00Z" },
  { id: "tkt_018", customerId: "cus_010", subject: "Seat count mismatch on invoice",              status: "open",    priority: "normal", createdAt: "2026-07-06T20:41:00Z" },
  { id: "tkt_019", customerId: "cus_008", subject: "Slack integration not posting alerts",        status: "pending", priority: "normal", createdAt: "2026-07-08T06:08:00Z" },
  { id: "tkt_020", customerId: "cus_011", subject: "Downgrade to starter mid-cycle",              status: "open",    priority: "low",    createdAt: "2026-07-09T14:27:00Z" },
];

async function main() {
  // Reset: drop children before parents, then recreate.
  for (const table of TABLE_NAMES) {
    await db.execute(`DROP TABLE IF EXISTS ${table}`);
  }
  for (const stmt of SCHEMA_STATEMENTS) {
    await db.execute(stmt);
  }

  await db.batch(
    [
      ...customers.map((c) => ({
        sql: "INSERT INTO customers (id, name, email, company, plan, status, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?)",
        args: [c.id, c.name, c.email, c.company, c.plan, c.status, c.createdAt],
      })),
      ...subscriptions.map((s) => ({
        sql: "INSERT INTO subscriptions (id, customerId, plan, status, mrr, renewsAt, trialEndsAt) VALUES (?, ?, ?, ?, ?, ?, ?)",
        args: [s.id, s.customerId, s.plan, s.status, s.mrr, s.renewsAt, s.trialEndsAt],
      })),
      ...invoices.map((i) => ({
        sql: "INSERT INTO invoices (id, customerId, amount, currency, status, issuedAt) VALUES (?, ?, ?, ?, ?, ?)",
        args: [i.id, i.customerId, i.amount, i.currency, i.status, i.issuedAt],
      })),
      ...tickets.map((t) => ({
        sql: "INSERT INTO tickets (id, customerId, subject, status, priority, createdAt) VALUES (?, ?, ?, ?, ?, ?)",
        args: [t.id, t.customerId, t.subject, t.status, t.priority, t.createdAt],
      })),
    ],
    "write",
  );

  // audit_log is intentionally left empty at seed time.
  console.log("Seed complete:");
  console.log(`  customers:     ${customers.length}`);
  console.log(`  subscriptions: ${subscriptions.length}`);
  console.log(`  invoices:      ${invoices.length}`);
  console.log(`  tickets:       ${tickets.length}`);
  console.log(`  audit_log:     0`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  });
