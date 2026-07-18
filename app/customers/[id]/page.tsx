import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import {
  getCustomerById,
  getSubscriptionsByCustomer,
  getInvoicesByCustomer,
  getTicketsByCustomer,
} from "@/lib/queries";
import {
  PlanBadge,
  CustomerStatusBadge,
  SubscriptionStatusBadge,
  InvoiceStatusBadge,
  TicketStatusBadge,
  PriorityBadge,
} from "@/components/Badge";
import { formatMoney, formatDate } from "@/lib/format";
import styles from "./detail.module.css";

export const dynamic = "force-dynamic";

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const customer = await getCustomerById(id);
  if (!customer) notFound();

  const [subscriptions, invoices, tickets] = await Promise.all([
    getSubscriptionsByCustomer(id),
    getInvoicesByCustomer(id),
    getTicketsByCustomer(id),
  ]);

  return (
    <>
      <div className={styles.back}>
        <Link href="/customers">
          <ArrowLeft size={16} strokeWidth={1.8} />
          Back to customers
        </Link>
      </div>

      <header className={styles.profile}>
        <div>
          <h1>{customer.name}</h1>
          <p className="muted">{customer.company}</p>
        </div>
        <div className={styles.badges}>
          <PlanBadge plan={customer.plan} />
          <CustomerStatusBadge status={customer.status} />
        </div>
      </header>

      <dl className={styles.meta}>
        <div>
          <dt>Email</dt>
          <dd>{customer.email}</dd>
        </div>
        <div>
          <dt>Customer ID</dt>
          <dd className="mono">{customer.id}</dd>
        </div>
        <div>
          <dt>Joined</dt>
          <dd>{formatDate(customer.createdAt)}</dd>
        </div>
      </dl>

      {/* Subscriptions */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Subscriptions</h2>
        <div className="tableWrap">
          <table className="table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Plan</th>
                <th>Status</th>
                <th className="num">MRR</th>
                <th>Renews</th>
                <th>Trial ends</th>
              </tr>
            </thead>
            <tbody>
              {subscriptions.map((s) => (
                <tr key={s.id}>
                  <td className="mono">{s.id}</td>
                  <td>
                    <PlanBadge plan={s.plan} />
                  </td>
                  <td>
                    <SubscriptionStatusBadge status={s.status} />
                  </td>
                  <td className="num">{formatMoney(s.mrr, "USD")}</td>
                  <td className="muted">{formatDate(s.renewsAt)}</td>
                  <td className="muted">
                    {s.trialEndsAt ? formatDate(s.trialEndsAt) : <span className="tertiary">None</span>}
                  </td>
                </tr>
              ))}
              {subscriptions.length === 0 && (
                <tr>
                  <td colSpan={6} className="empty">
                    No subscriptions.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Invoices */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Invoices</h2>
        <div className="tableWrap">
          <table className="table">
            <thead>
              <tr>
                <th>Invoice</th>
                <th className="num">Amount</th>
                <th>Status</th>
                <th>Issued</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((i) => (
                <tr key={i.id}>
                  <td className="mono">{i.id}</td>
                  <td className="num">{formatMoney(i.amount, i.currency)}</td>
                  <td>
                    <InvoiceStatusBadge status={i.status} />
                  </td>
                  <td className="muted">{formatDate(i.issuedAt)}</td>
                </tr>
              ))}
              {invoices.length === 0 && (
                <tr>
                  <td colSpan={4} className="empty">
                    No invoices.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Tickets */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Tickets</h2>
        <div className="tableWrap">
          <table className="table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Subject</th>
                <th>Status</th>
                <th>Priority</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {tickets.map((t) => (
                <tr key={t.id}>
                  <td className="mono">{t.id}</td>
                  <td>{t.subject}</td>
                  <td>
                    <TicketStatusBadge status={t.status} />
                  </td>
                  <td>
                    <PriorityBadge priority={t.priority} />
                  </td>
                  <td className="muted">{formatDate(t.createdAt)}</td>
                </tr>
              ))}
              {tickets.length === 0 && (
                <tr>
                  <td colSpan={5} className="empty">
                    No tickets.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
