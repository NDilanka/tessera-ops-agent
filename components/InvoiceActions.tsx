"use client";

// Per-row invoice actions (mark refunded / void). Both are destructive, so each
// opens a confirm dialog before calling the server action.
import { useState, useTransition } from "react";
import { runInvoiceAction } from "@/lib/actions";
import type { InvoiceStatus } from "@/lib/types";
import styles from "./InvoiceActions.module.css";

type Pending = { action: "refund" | "void"; label: string } | null;

export function InvoiceActions({
  invoiceId,
  status,
}: {
  invoiceId: string;
  status: InvoiceStatus;
}) {
  const [pending, setPending] = useState<Pending>(null);
  const [error, setError] = useState<string | null>(null);
  const [isRunning, startTransition] = useTransition();

  // Refund / void only make sense while an invoice is still live.
  const canRefund = status === "paid" || status === "open";
  const canVoid = status === "open" || status === "paid";

  if (!canRefund && !canVoid) {
    return <span className="muted">—</span>;
  }

  function confirm() {
    if (!pending) return;
    setError(null);
    const { action } = pending;
    startTransition(async () => {
      const fd = new FormData();
      fd.set("invoiceId", invoiceId);
      fd.set("action", action);
      const res = await runInvoiceAction(fd);
      if (!res.ok) {
        setError(res.error ?? "Action failed.");
        return;
      }
      setPending(null);
    });
  }

  return (
    <div className="actionRow">
      {canRefund && (
        <button
          className={styles.trigger}
          onClick={() => setPending({ action: "refund", label: "refunded" })}
        >
          Refund
        </button>
      )}
      {canVoid && (
        <button
          className={`${styles.trigger} ${styles.triggerDanger}`}
          onClick={() => setPending({ action: "void", label: "void" })}
        >
          Void
        </button>
      )}

      {pending && (
        <div
          className={styles.overlay}
          role="dialog"
          aria-modal="true"
          onClick={() => !isRunning && setPending(null)}
        >
          <div className={styles.dialog} onClick={(e) => e.stopPropagation()}>
            <h3 className={styles.title}>
              Mark {invoiceId} as {pending.label}?
            </h3>
            <p className={styles.body}>
              This updates the invoice status and writes an entry to the audit
              log. This action cannot be undone from the dashboard.
            </p>
            {error && <p className="errText">{error}</p>}
            <div className={styles.actions}>
              <button
                className="btn btn-glass"
                onClick={() => setPending(null)}
                disabled={isRunning}
              >
                Cancel
              </button>
              <button
                className={
                  pending.action === "void"
                    ? "btn btn-filled btn-destructive"
                    : "btn btn-filled"
                }
                onClick={confirm}
                disabled={isRunning}
              >
                {isRunning ? "Working…" : `Confirm ${pending.action}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
