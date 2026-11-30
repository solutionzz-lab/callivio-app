import { auditLogs, withBusinessTransaction } from "@Callivio/db";

import { requireBusinessMembership } from "../authz";
import type { DomainContext } from "./context";

const SENSITIVE_KEY = /password|token|secret|authorization|cookie|api[_-]?key|credential|card|cvv|signature/i;

/** Removes fields that must never reach an audit row, then caps string size. */
export function scrubAuditMetadata(value: unknown, depth = 0): Record<string, unknown> | unknown {
  if (depth > 4 || value === null || value === undefined) return {};
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => scrubAuditMetadata(item, depth + 1));
  if (typeof value !== "object") return typeof value === "string" ? value.slice(0, 500) : value;
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY.test(key)) continue;
    result[key] = scrubAuditMetadata(item, depth + 1);
  }
  return result;
}

export type AuditEventInput = {
  userId: string;
  businessId: string;
  eventType: string;
  entityType: string;
  entityId?: string | null;
  payload?: Record<string, unknown>;
  /** When false, the caller gets no membership re-check (trusted worker context). */
  requireMembership?: boolean;
};

/**
 * The single entry point for new security/privacy audit rows. Actor identity
 * comes from the server-side transaction context, never from a client payload.
 */
export async function recordAuditEvent(context: DomainContext, input: AuditEventInput): Promise<void> {
  const payload = scrubAuditMetadata(input.payload ?? {}) as Record<string, unknown>;
  await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    if (input.requireMembership !== false) await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId });
    await tx.insert(auditLogs).values({
      businessId: input.businessId,
      actorUserId: input.userId,
      eventType: input.eventType.slice(0, 120),
      entityType: input.entityType.slice(0, 120),
      entityId: input.entityId ?? null,
      payload,
    });
  });
}
