// Read-side data access. Every query is parameterized — no string concatenation
// of user input into SQL. These run in server components and server actions.
import { db } from "./db";
import type {
  Customer,
  Subscription,
  Invoice,
  Ticket,
  AuditLogEntry,
  CustomerStatus,
  Plan,
  InvoiceStatus,
  TicketStatus,
  TicketPriority,
} from "./types";
import type { Row } from "@libsql/client";

// libSQL returns loosely-typed rows; the schema guarantees the shape, so we cast
// through `unknown` after each query rather than validating every column.
function rows<T>(r: { rows: Row[] }): T[] {
  return r.rows as unknown as T[];
}

// --- Customers --------------------------------------------------------------
export interface CustomerFilters {
  q?: string;
  plan?: Plan;
  status?: CustomerStatus;
}

export async function getCustomers(f: CustomerFilters = {}): Promise<Customer[]> {
  const where: string[] = [];
  const args: (string | number)[] = [];

  if (f.q) {
    where.push("(name LIKE ? OR email LIKE ? OR company LIKE ?)");
    const like = `%${f.q}%`;
    args.push(like, like, like);
  }
  if (f.plan) {
    where.push("plan = ?");
    args.push(f.plan);
  }
  if (f.status) {
    where.push("status = ?");
    args.push(f.status);
  }

  const sql =
    "SELECT * FROM customers" +
    (where.length ? ` WHERE ${where.join(" AND ")}` : "") +
    " ORDER BY createdAt DESC";
  return rows<Customer>(await db.execute({ sql, args }));
}

export async function getCustomerById(id: string): Promise<Customer | null> {
  const r = await db.execute({
    sql: "SELECT * FROM customers WHERE id = ?",
    args: [id],
  });
  return (rows<Customer>(r)[0] as Customer | undefined) ?? null;
}

export async function getSubscriptionsByCustomer(
  customerId: string,
): Promise<Subscription[]> {
  return rows<Subscription>(
    await db.execute({
      sql: "SELECT * FROM subscriptions WHERE customerId = ? ORDER BY renewsAt DESC",
      args: [customerId],
    }),
  );
}

// --- Invoices ---------------------------------------------------------------
/** An invoice joined with its customer's display name/company for table views. */
export interface InvoiceWithCustomer extends Invoice {
  customerName: string;
  company: string;
}

export async function getInvoices(
  status?: InvoiceStatus,
): Promise<InvoiceWithCustomer[]> {
  const where = status ? " WHERE i.status = ?" : "";
  const args = status ? [status] : [];
  return rows<InvoiceWithCustomer>(
    await db.execute({
      sql:
        "SELECT i.*, c.name AS customerName, c.company AS company " +
        "FROM invoices i JOIN customers c ON c.id = i.customerId" +
        where +
        " ORDER BY i.issuedAt DESC",
      args,
    }),
  );
}

export async function getInvoicesByCustomer(
  customerId: string,
): Promise<Invoice[]> {
  return rows<Invoice>(
    await db.execute({
      sql: "SELECT * FROM invoices WHERE customerId = ? ORDER BY issuedAt DESC",
      args: [customerId],
    }),
  );
}

export async function getInvoiceById(id: string): Promise<Invoice | null> {
  const r = await db.execute({
    sql: "SELECT * FROM invoices WHERE id = ?",
    args: [id],
  });
  return (rows<Invoice>(r)[0] as Invoice | undefined) ?? null;
}

// --- Tickets ----------------------------------------------------------------
export interface TicketWithCustomer extends Ticket {
  customerName: string;
  company: string;
}

export interface TicketFilters {
  status?: TicketStatus;
  priority?: TicketPriority;
}

export async function getTickets(
  f: TicketFilters = {},
): Promise<TicketWithCustomer[]> {
  const where: string[] = [];
  const args: string[] = [];
  if (f.status) {
    where.push("t.status = ?");
    args.push(f.status);
  }
  if (f.priority) {
    where.push("t.priority = ?");
    args.push(f.priority);
  }
  return rows<TicketWithCustomer>(
    await db.execute({
      sql:
        "SELECT t.*, c.name AS customerName, c.company AS company " +
        "FROM tickets t JOIN customers c ON c.id = t.customerId" +
        (where.length ? ` WHERE ${where.join(" AND ")}` : "") +
        " ORDER BY t.createdAt DESC",
      args,
    }),
  );
}

export async function getTicketsByCustomer(
  customerId: string,
): Promise<Ticket[]> {
  return rows<Ticket>(
    await db.execute({
      sql: "SELECT * FROM tickets WHERE customerId = ? ORDER BY createdAt DESC",
      args: [customerId],
    }),
  );
}

export async function getTicketById(id: string): Promise<Ticket | null> {
  const r = await db.execute({
    sql: "SELECT * FROM tickets WHERE id = ?",
    args: [id],
  });
  return (rows<Ticket>(r)[0] as Ticket | undefined) ?? null;
}

// --- Audit log --------------------------------------------------------------
export async function getAuditLog(): Promise<AuditLogEntry[]> {
  return rows<AuditLogEntry>(
    await db.execute("SELECT * FROM audit_log ORDER BY createdAt DESC, id DESC"),
  );
}
