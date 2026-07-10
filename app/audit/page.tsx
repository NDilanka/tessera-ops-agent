import { getAuditLog } from "@/lib/queries";
import { formatDateTime } from "@/lib/format";

// Force a fresh read on every request so newly-logged actions appear immediately.
export const dynamic = "force-dynamic";

export default async function AuditPage() {
  const entries = await getAuditLog();

  return (
    <>
      <header className="pageHeader">
        <h1>Audit log</h1>
        <p>Every operator action, newest first.</p>
      </header>

      <div className="tableWrap">
        <table className="table">
          <thead>
            <tr>
              <th>When</th>
              <th>Actor</th>
              <th>Action</th>
              <th>Entity</th>
              <th>Detail</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.id}>
                <td className="muted">{formatDateTime(e.createdAt)}</td>
                <td>{e.actor}</td>
                <td className="mono">{e.action}</td>
                <td className="muted">
                  {e.entity} · {e.entityId}
                </td>
                <td>{e.detail}</td>
              </tr>
            ))}
            {entries.length === 0 && (
              <tr>
                <td colSpan={5} className="empty">
                  No activity yet. Actions on invoices and tickets will appear
                  here.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
