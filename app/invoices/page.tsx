import Link from "next/link";
import { getInvoices } from "@/lib/queries";
import type { InvoiceStatus } from "@/lib/types";
import { InvoiceStatusBadge } from "@/components/Badge";
import { InvoiceActions } from "@/components/InvoiceActions";
import { TableFilters } from "@/components/TableFilters";
import { formatMoney, formatDate, formatLabel } from "@/lib/format";

export const dynamic = "force-dynamic";

const STATUSES: InvoiceStatus[] = ["paid", "open", "refunded", "void"];

type Search = { [key: string]: string | string[] | undefined };

function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const sp = await searchParams;
  const status = one(sp.status);
  const filter =
    status && STATUSES.includes(status as InvoiceStatus)
      ? (status as InvoiceStatus)
      : undefined;

  const invoices = await getInvoices(filter);

  return (
    <>
      <header className="pageHeader">
        <h1>Invoices</h1>
        <p>Review billing and apply manual refunds or voids.</p>
      </header>

      <TableFilters
        selects={[
          {
            param: "status",
            label: "Status",
            options: STATUSES.map((s) => ({ value: s, label: formatLabel(s) })),
          },
        ]}
      />

      <div className="tableWrap">
        <table className="table">
          <thead>
            <tr>
              <th>Invoice</th>
              <th>Customer</th>
              <th className="num">Amount</th>
              <th>Status</th>
              <th>Issued</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((i) => (
              <tr key={i.id}>
                <td className="mono">{i.id}</td>
                <td>
                  <Link href={`/customers/${i.customerId}`}>
                    {i.customerName}
                  </Link>
                </td>
                <td className="num">{formatMoney(i.amount, i.currency)}</td>
                <td>
                  <InvoiceStatusBadge status={i.status} />
                </td>
                <td className="muted">{formatDate(i.issuedAt)}</td>
                <td>
                  <InvoiceActions invoiceId={i.id} status={i.status} />
                </td>
              </tr>
            ))}
            {invoices.length === 0 && (
              <tr>
                <td colSpan={6} className="empty">
                  No invoices match this filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
