import { and, desc, eq, gte, ilike, lte, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";

import { billingAccounts, billingTransactions } from "@Callivio/db";
import { billingAccess } from "@Callivio/domain";
import { jsonError } from "@/lib/api-helpers";
import { operatorRoute } from "@/lib/operator-request";

export const dynamic = "force-dynamic";

/** Tenant-scoped, admin-only invoice/transaction history over provider-confirmed rows. */
export const GET = operatorRoute(async ({ businessId, transaction, request }) => transaction(async (tx, role) => {
  const [account] = await tx.select().from(billingAccounts).where(eq(billingAccounts.businessId, businessId)).limit(1);
  const access = billingAccess(role, account ?? null, Boolean(process.env.POLAR_ACCESS_TOKEN && process.env.POLAR_ORGANIZATION_ID));
  if (!access.hasBillingManagementAccess) return jsonError("Billing management requires an admin role.", 403, "forbidden");

  const url = new URL(request.url);
  const optional = (key: string) => url.searchParams.get(key) ?? undefined;
  const limit = Math.min(Math.max(Math.trunc(Number(url.searchParams.get("limit") ?? 20)), 1), 100);
  const offset = Math.max(Math.trunc(Number(url.searchParams.get("offset") ?? 0)), 0);
  const search = optional("search")?.trim().slice(0, 120);
  const conditions = [eq(billingTransactions.businessId, businessId)];
  if (search) conditions.push(or(ilike(billingTransactions.description, `%${search}%`), ilike(billingTransactions.sourceId, `%${search}%`), ilike(billingTransactions.status, `%${search}%`))!);
  if (optional("status")) conditions.push(eq(billingTransactions.status, optional("status")!));
  if (optional("kind")) conditions.push(eq(billingTransactions.kind, optional("kind")!));
  if (optional("from")) { const from = new Date(optional("from")!); if (!Number.isNaN(from.getTime())) conditions.push(gte(billingTransactions.occurredAt, from)); }
  if (optional("to")) { const to = new Date(optional("to")!); if (!Number.isNaN(to.getTime())) conditions.push(lte(billingTransactions.occurredAt, to)); }
  const filter = and(...conditions);
  const rows = await tx.select({
    id: billingTransactions.id,
    kind: billingTransactions.kind,
    sourceId: billingTransactions.sourceId,
    status: billingTransactions.status,
    amountCents: billingTransactions.amountCents,
    refundedAmountCents: billingTransactions.refundedAmountCents,
    currency: billingTransactions.currency,
    description: billingTransactions.description,
    invoiceUrl: billingTransactions.invoiceUrl,
    occurredAt: billingTransactions.occurredAt,
  }).from(billingTransactions).where(filter).orderBy(desc(billingTransactions.occurredAt)).limit(limit + 1).offset(offset);
  const [total] = await tx.select({ count: sql<number>`count(*)::int` }).from(billingTransactions).where(filter);
  return NextResponse.json({
    transactions: rows.slice(0, limit),
    pagination: { limit, offset, total: Number(total?.count ?? 0), hasNext: rows.length > limit },
  });
}));
