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
}

export async function recordAudit(input: AuditInput): Promise<void> {
  await db.execute({
    sql: "INSERT INTO audit_log (id, actor, action, entity, entityId, detail, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?)",
    args: [
      randomUUID(),
      input.actor,
      input.action,
      input.entity,
      input.entityId,
      input.detail,
      new Date().toISOString(),
    ],
  });
}
