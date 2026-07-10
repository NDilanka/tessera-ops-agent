// Database schema as plain SQL. Applied by `npm run seed` (scripts/seed.ts) and
// kept here so the shape of the data lives in one obvious place.
//
// SQLite has no enums; the allowed values for the *_status / plan / priority
// columns are documented next to each table and enforced in the app layer
// (see lib/validation.ts) and by the seed data itself.

export const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS customers (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    email      TEXT NOT NULL,
    company    TEXT NOT NULL,
    plan       TEXT NOT NULL,           -- starter | pro | enterprise
    status     TEXT NOT NULL,           -- active | trial | churned
    createdAt  TEXT NOT NULL            -- ISO 8601
  )`,

  `CREATE TABLE IF NOT EXISTS subscriptions (
    id           TEXT PRIMARY KEY,
    customerId   TEXT NOT NULL REFERENCES customers(id),
    plan         TEXT NOT NULL,         -- starter | pro | enterprise
    status       TEXT NOT NULL,         -- active | past_due | canceled
    mrr          INTEGER NOT NULL,      -- monthly recurring revenue, whole currency units
    renewsAt     TEXT NOT NULL,         -- ISO 8601
    trialEndsAt  TEXT                   -- ISO 8601, nullable
  )`,

  `CREATE TABLE IF NOT EXISTS invoices (
    id          TEXT PRIMARY KEY,       -- INV-1001, INV-1002, ...
    customerId  TEXT NOT NULL REFERENCES customers(id),
    amount      INTEGER NOT NULL,       -- whole currency units
    currency    TEXT NOT NULL,          -- USD, EUR, ...
    status      TEXT NOT NULL,          -- paid | open | refunded | void
    issuedAt    TEXT NOT NULL           -- ISO 8601
  )`,

  `CREATE TABLE IF NOT EXISTS tickets (
    id          TEXT PRIMARY KEY,
    customerId  TEXT NOT NULL REFERENCES customers(id),
    subject     TEXT NOT NULL,
    status      TEXT NOT NULL,          -- open | pending | solved
    priority    TEXT NOT NULL,          -- low | normal | high | urgent
    createdAt   TEXT NOT NULL           -- ISO 8601
  )`,

  `CREATE TABLE IF NOT EXISTS audit_log (
    id         TEXT PRIMARY KEY,
    actor      TEXT NOT NULL,           -- who performed the action
    action     TEXT NOT NULL,           -- e.g. invoice.refund, ticket.status_change
    entity     TEXT NOT NULL,           -- customer | subscription | invoice | ticket
    entityId   TEXT NOT NULL,
    detail     TEXT NOT NULL,           -- human-readable summary of the change
    createdAt  TEXT NOT NULL,           -- ISO 8601
    toolCallId TEXT                     -- copilot tool-call id (idempotency key), NULL for manual actions
  )`,

  // Mock outbox for the copilot's sendEmail tool. Nothing is actually sent —
  // rows here are the record of what the operator approved. (Stage 2 / AI.)
  `CREATE TABLE IF NOT EXISTS emails (
    id          TEXT PRIMARY KEY,
    customerId  TEXT NOT NULL REFERENCES customers(id),
    toEmail     TEXT NOT NULL,
    subject     TEXT NOT NULL,
    body        TEXT NOT NULL,
    sentAt      TEXT NOT NULL           -- ISO 8601
  )`,
];

/** Tables in dependency-safe drop order (children before parents). */
export const TABLE_NAMES = [
  "audit_log",
  "emails",
  "tickets",
  "invoices",
  "subscriptions",
  "customers",
] as const;
