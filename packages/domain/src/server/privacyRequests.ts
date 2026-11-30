import { count, desc, eq } from "drizzle-orm";

import { auditLogs, privacyRequests, withBusinessTransaction } from "@Callivio/db";

import { requireBusinessMembership } from "../authz";
import type { DomainContext } from "./context";
import { recordAuditEvent } from "./audit";

export type PrivacyRequestKind = "export" | "delete";
export type PrivacyRequestStatus = "pending" | "processing" | "completed" | "rejected" | "canceled";
export type PrivacyRequest = {
  id: string;
  kind: PrivacyRequestKind;
  status: PrivacyRequestStatus;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
};

/**
 * Records a privacy request. Nothing is exported or deleted by this call; a
 * request is a durable, auditable record that a verified workflow can act on.
 */
export async function createPrivacyRequest(
  context: DomainContext,
  input: { userId: string; businessId: string; kind: PrivacyRequestKind; metadata?: Record<string, unknown> },
): Promise<PrivacyRequest> {
  const metadata = input.metadata ?? {};
  return await withBusinessTransaction(context.db, { ...input, actorType: "operator" }, async (tx) => {
    await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId, minimumRole: "business_admin" });
    const inserted = await tx.insert(privacyRequests).values({ businessId: input.businessId, requestedByUserId: input.userId, kind: input.kind, status: "pending", metadata }).returning();
    const row = inserted[0];
    if (!row) throw new Error("The privacy request could not be recorded.");
    await tx.insert(auditLogs).values({ businessId: input.businessId, actorUserId: input.userId, eventType: `privacy.${input.kind}_requested`, entityType: "privacy_request", entityId: row.id, payload: { status: "pending" } });
    return {
      id: row.id,
      kind: row.kind as PrivacyRequestKind,
      status: row.status as PrivacyRequestStatus,
      metadata: row.metadata,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      completedAt: row.completedAt?.toISOString() ?? null,
    };
  });
}

export async function listPrivacyRequests(
  context: DomainContext,
  input: { userId: string; businessId: string; limit?: number; offset?: number },
): Promise<{ requests: PrivacyRequest[]; pagination: { limit: number; offset: number; total: number } }> {
  return await withBusinessTransaction(context.db, { ...input, actorType: "operator" }, async (tx) => {
    await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId, minimumRole: "business_admin" });
    const limit = Math.min(Math.max(Math.trunc(input.limit ?? 20), 1), 100);
    const offset = Math.max(Math.trunc(input.offset ?? 0), 0);
    const [rows, total] = await Promise.all([
      tx.select().from(privacyRequests).where(eq(privacyRequests.businessId, input.businessId)).orderBy(desc(privacyRequests.createdAt)).limit(limit).offset(offset),
      tx.select({ value: count() }).from(privacyRequests).where(eq(privacyRequests.businessId, input.businessId)),
    ]);
    return {
      requests: rows.map((row) => ({
        id: row.id,
        kind: row.kind as PrivacyRequestKind,
        status: row.status as PrivacyRequestStatus,
        metadata: row.metadata,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        completedAt: row.completedAt?.toISOString() ?? null,
      })),
      pagination: { limit, offset, total: Number(total[0]?.value ?? 0) },
    };
  });
}
