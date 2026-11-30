import { and, asc, desc, eq, gte, ilike, lte, notLike, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";

import { auditLogs } from "@Callivio/db";
import { hasMinimumRole } from "@Callivio/domain";
import { AUDIT_CATEGORIES, auditCategory, auditCategoryPrefixes, isUuid, type AuditCategory } from "@Callivio/shared";
import { jsonError } from "@/lib/api-helpers";
import { operatorRoute } from "@/lib/operator-request";

export const dynamic = "force-dynamic";

/** Tenant-scoped security audit explorer. Admin role enforced in the transaction. */
export const GET = operatorRoute(async ({ request, businessId, transaction }) => transaction(async (tx, role) => {
  if (!hasMinimumRole(role, "business_admin")) return jsonError("Security audit access requires an admin role.", 403, "forbidden");
  const url = new URL(request.url);
  const optional = (key: string) => url.searchParams.get(key) ?? undefined;
  const limit = Math.min(Math.max(Math.trunc(Number(url.searchParams.get("limit") ?? 50)), 1), 100);
  const offset = Math.max(Math.trunc(Number(url.searchParams.get("offset") ?? 0)), 0);
  const search = optional("search")?.trim().slice(0, 120);
  const category = optional("category") as AuditCategory | undefined;
  const actor = optional("actor");
  const success = optional("success");
  const conditions = [eq(auditLogs.businessId, businessId)];

  if (search) conditions.push(or(
    ilike(auditLogs.eventType, `%${search}%`),
    ilike(auditLogs.entityType, `%${search}%`),
    ilike(sql<string>`coalesce(${auditLogs.entityId}::text, '')`, `%${search}%`),
  )!);
  if (category && (AUDIT_CATEGORIES as readonly string[]).includes(category)) {
    const prefixes = auditCategoryPrefixes(category);
    if (prefixes.length) conditions.push(or(...prefixes.map((prefix) => ilike(auditLogs.eventType, prefix)))!);
    else if (category === "other") conditions.push(and(...PREFIX_ALL().map((prefix) => notLike(auditLogs.eventType, prefix)))!);
  }
  if (actor && isUuid(actor)) conditions.push(eq(auditLogs.actorUserId, actor));
  if (optional("from")) { const from = new Date(optional("from")!); if (!Number.isNaN(from.getTime())) conditions.push(gte(auditLogs.createdAt, from)); }
  if (optional("to")) { const to = new Date(optional("to")!); if (!Number.isNaN(to.getTime())) conditions.push(lte(auditLogs.createdAt, to)); }
  if (success === "true" || success === "false") conditions.push(sql`${auditLogs.payload}->>'success' = ${success}`);
  const filter = and(...conditions);
  const order = optional("sort") === "oldest" ? [asc(auditLogs.createdAt)] : [desc(auditLogs.createdAt)];
  const [rows, total] = await Promise.all([
    tx.select({
      id: auditLogs.id,
      eventType: auditLogs.eventType,
      entityType: auditLogs.entityType,
      entityId: auditLogs.entityId,
      actorUserId: auditLogs.actorUserId,
      payload: auditLogs.payload,
      createdAt: auditLogs.createdAt,
    }).from(auditLogs).where(filter).orderBy(...order).limit(limit + 1).offset(offset),
    tx.select({ count: sql<number>`count(*)::int` }).from(auditLogs).where(filter),
  ]);
  return NextResponse.json({
    events: rows.slice(0, limit).map((row) => ({ ...row, category: auditCategory(row.eventType), createdAt: row.createdAt.toISOString() })),
    pagination: { limit, offset, total: Number(total[0]?.count ?? 0), hasNext: rows.length > limit },
  });
}));

function PREFIX_ALL(): string[] {
  return (AUDIT_CATEGORIES as readonly AuditCategory[]).flatMap((item) => [...auditCategoryPrefixes(item)]);
}
