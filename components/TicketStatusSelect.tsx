"use client";

// Inline status changer for a ticket row. Selecting a new status calls the
// server action, which updates the ticket and appends an audit entry.
import { useState, useTransition } from "react";
import { changeTicketStatus } from "@/lib/actions";
import { formatLabel } from "@/lib/format";
import type { TicketStatus } from "@/lib/types";

const STATUSES: TicketStatus[] = ["open", "pending", "solved"];

export function TicketStatusSelect({
  ticketId,
  status,
}: {
  ticketId: string;
  status: TicketStatus;
}) {
  const [value, setValue] = useState<TicketStatus>(status);
  const [isRunning, startTransition] = useTransition();

  function onChange(next: TicketStatus) {
    const prev = value;
    setValue(next);
    startTransition(async () => {
      const fd = new FormData();
      fd.set("ticketId", ticketId);
      fd.set("status", next);
      const res = await changeTicketStatus(fd);
      if (!res.ok) setValue(prev); // revert on failure
    });
  }

  return (
    <select
      className="select"
      value={value}
      disabled={isRunning}
      onChange={(e) => onChange(e.target.value as TicketStatus)}
      aria-label={`Change status for ticket ${ticketId}`}
    >
      {STATUSES.map((s) => (
        <option key={s} value={s}>
          {formatLabel(s)}
        </option>
      ))}
    </select>
  );
}
