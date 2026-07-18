import Link from "next/link";
import { getCustomers } from "@/lib/queries";
import type { CustomerFilters } from "@/lib/queries";
import type { Plan, CustomerStatus } from "@/lib/types";
import { PlanBadge, CustomerStatusBadge } from "@/components/Badge";
import { TableFilters } from "@/components/TableFilters";
import { formatDate, formatLabel } from "@/lib/format";

const PLANS: Plan[] = ["starter", "pro", "enterprise"];
const STATUSES: CustomerStatus[] = ["active", "trial", "churned"];

// Data-backed page: render per request rather than prerendering at build time.
export const dynamic = "force-dynamic";

type Search = { [key: string]: string | string[] | undefined };

function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const sp = await searchParams;
  const filters: CustomerFilters = {};

  const q = one(sp.q);
  if (q) filters.q = q;
  const plan = one(sp.plan);
  if (plan && PLANS.includes(plan as Plan)) filters.plan = plan as Plan;
  const status = one(sp.status);
  if (status && STATUSES.includes(status as CustomerStatus))
    filters.status = status as CustomerStatus;

  const customers = await getCustomers(filters);

  return (
    <>
      <header className="pageHeader">
        <h1>Customers</h1>
        <p>{customers.length} of the accounts in your workspace.</p>
      </header>

      <TableFilters
        searchParam="q"
        searchPlaceholder="Search name, email, or company"
        selects={[
          {
            param: "plan",
            label: "Plan",
            options: PLANS.map((p) => ({ value: p, label: formatLabel(p) })),
          },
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
              <th>Customer</th>
              <th>Company</th>
              <th>Email</th>
              <th>Plan</th>
              <th>Status</th>
              <th>Created</th>
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.id}>
                <td>
                  <Link href={`/customers/${c.id}`}>{c.name}</Link>
                </td>
                <td>{c.company}</td>
                <td className="muted">{c.email}</td>
                <td>
                  <PlanBadge plan={c.plan} />
                </td>
                <td>
                  <CustomerStatusBadge status={c.status} />
                </td>
                <td className="muted">{formatDate(c.createdAt)}</td>
              </tr>
            ))}
            {customers.length === 0 && (
              <tr>
                <td colSpan={6} className="empty">
                  No customers match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
