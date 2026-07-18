// Small pure formatters shared by the table views.

/** Money as whole units with an ISO currency prefix, e.g. "USD 1,200". */
export function formatMoney(amount: number, currency: string): string {
  return `${currency} ${amount.toLocaleString("en-US")}`;
}

/** Lowercase data value → display label, e.g. "enterprise" → "Enterprise". */
export function formatLabel(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** ISO timestamp → "Jul 10, 2026". */
export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/** ISO timestamp → "Jul 10, 2026, 08:12" for the audit trail. */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}
