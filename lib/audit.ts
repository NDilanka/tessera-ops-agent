// Append-only writer for the audit_log table. Manual operator actions call this
// to record what changed, when, and by whom.
import { randomUUID } from "crypto";
import { db } from "./db";

export interface AuditInput {
  actor: string;
  action: string;
  entity: string;
  entityId: string;
  detail: string;
  /**
   * Copilot tool-call id. Used as an idempotency key so the same approved (or
   * rejected) tool call is never recorded — and therefore never executed — twice.
   * Omitted for manual operator actions.
   */
  toolCallId?: string;
}

export async function recordAudit(input: AuditInput): Promise<void> {
  await db.execute({
    sql: "INSERT INTO audit_log (id, actor, action, entity, entityId, detail, createdAt, toolCallId) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    args: [
      randomUUID(),
      input.actor,
      input.action,
      input.entity,
      input.entityId,
      input.detail,
      new Date().toISOString(),
      input.toolCallId ?? null,
    ],
  });
}

/**
 * Has this copilot tool call already been recorded by the given actor? Callers
 * use it to make mutations idempotent per approval (actor = approved) and to
 * dedupe rejection logging (actor = rejected), closing the double-approve /
 * concurrent-POST double-execution window.
 */
export async function toolCallAudited(
  toolCallId: string,
  actor: string,
): Promise<boolean> {
  const res = await db.execute({
    sql: "SELECT 1 FROM audit_log WHERE toolCallId = ? AND actor = ? LIMIT 1",
    args: [toolCallId, actor],
  });
  return res.rows.length > 0;
}
