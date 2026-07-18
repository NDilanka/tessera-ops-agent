import Link from "next/link";
import { getTickets } from "@/lib/queries";
import type { TicketFilters } from "@/lib/queries";
import type { TicketStatus, TicketPriority } from "@/lib/types";
import { PriorityBadge } from "@/components/Badge";
import { TicketStatusSelect } from "@/components/TicketStatusSelect";
import { TableFilters } from "@/components/TableFilters";
import { formatDate, formatLabel } from "@/lib/format";

export const dynamic = "force-dynamic";

const STATUSES: TicketStatus[] = ["open", "pending", "solved"];
const PRIORITIES: TicketPriority[] = ["low", "normal", "high", "urgent"];

type Search = { [key: string]: string | string[] | undefined };

function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export default async function TicketsPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const sp = await searchParams;
  const filters: TicketFilters = {};

  const status = one(sp.status);
  if (status && STATUSES.includes(status as TicketStatus))
    filters.status = status as TicketStatus;
  const priority = one(sp.priority);
  if (priority && PRIORITIES.includes(priority as TicketPriority))
    filters.priority = priority as TicketPriority;

  const tickets = await getTickets(filters);

  return (
    <>
      <header className="pageHeader">
        <h1>Tickets</h1>
        <p>Support queue across all accounts. Change a status inline.</p>
      </header>

      <TableFilters
        selects={[
          {
            param: "status",
            label: "Status",
            options: STATUSES.map((s) => ({ value: s, label: formatLabel(s) })),
          },
          {
            param: "priority",
            label: "Priority",
            options: PRIORITIES.map((p) => ({ value: p, label: formatLabel(p) })),
          },
        ]}
      />

      <div className="tableWrap">
        <table className="table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Subject</th>
              <th>Customer</th>
              <th>Priority</th>
              <th>Created</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {tickets.map((t) => (
              <tr key={t.id}>
                <td className="mono">{t.id}</td>
                <td>{t.subject}</td>
                <td>
                  <Link href={`/customers/${t.customerId}`}>
                    {t.customerName}
                  </Link>
                </td>
                <td>
                  <PriorityBadge priority={t.priority} />
                </td>
                <td className="muted">{formatDate(t.createdAt)}</td>
                <td>
                  <TicketStatusSelect ticketId={t.id} status={t.status} />
                </td>
              </tr>
            ))}
            {tickets.length === 0 && (
              <tr>
                <td colSpan={6} className="empty">
                  No tickets match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
