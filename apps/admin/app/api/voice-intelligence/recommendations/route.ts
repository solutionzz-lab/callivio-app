import { NextResponse } from "next/server";
import { z } from "zod";

import { and, desc, eq, gte, ilike, lt } from "drizzle-orm";

import { improvementRecommendations, withBusinessTransaction } from "@Callivio/db";
import { requireBusinessMembership } from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
  status: z.enum(["open", "dismissed", "addressed"]).optional(),
  category: z.string().max(64).optional(),
  search: z.string().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

const bodySchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["dismissed", "addressed"]),
});

/** Lists improvement recommendations; POST to dismiss or address one. */
export const GET = operatorRoute(async ({ request, userId, businessId, domain }) => {
  const params = new URL(request.url).searchParams;
  const query = querySchema.parse(Object.fromEntries(["from", "to", "status", "category", "search", "limit"].flatMap((name) => {
    const value = params.get(name);
    return value ? [[name, value]] : [];
  })));
  const limit = Math.min(Math.max(Math.trunc(query.limit ?? 50), 1), 100);
  const now = new Date();
  const from = query.from ? new Date(query.from) : new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const to = query.to ? new Date(query.to) : now;

  const rows = await withBusinessTransaction(domain.db, { userId, businessId, actorType: "operator" }, async (tx) => {
    await requireBusinessMembership(tx, { userId, businessId });
    const conditions = [
      eq(improvementRecommendations.businessId, businessId),
      gte(improvementRecommendations.createdAt, from),
      lt(improvementRecommendations.createdAt, to),
    ];
    if (query.status) conditions.push(eq(improvementRecommendations.status, query.status));
    if (query.category) conditions.push(eq(improvementRecommendations.category, query.category));
    if (query.search) {
      const pattern = `%${query.search}%`;
      conditions.push(ilike(improvementRecommendations.title, pattern));
      conditions.push(ilike(improvementRecommendations.description, pattern));
    }

    const items = await tx.select({
      id: improvementRecommendations.id,
      callId: improvementRecommendations.callId,
      category: improvementRecommendations.category,
      title: improvementRecommendations.title,
      description: improvementRecommendations.description,
      evidence: improvementRecommendations.evidence,
      source: improvementRecommendations.source,
      status: improvementRecommendations.status,
      dismissedByUserId: improvementRecommendations.dismissedByUserId,
      dismissedAt: improvementRecommendations.dismissedAt,
      addressedAt: improvementRecommendations.addressedAt,
      createdAt: improvementRecommendations.createdAt,
    }).from(improvementRecommendations)
      .where(and(...conditions.filter(Boolean)))
      .orderBy(desc(improvementRecommendations.createdAt))
      .limit(limit);

    return items.map((row) => ({
      id: row.id,
      callId: row.callId,
      category: row.category,
      title: row.title,
      description: row.description,
      evidence: row.evidence,
      source: row.source,
      status: row.status,
      dismissedByUserId: row.dismissedByUserId,
      dismissedAt: row.dismissedAt?.toISOString() ?? null,
      addressedAt: row.addressedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    }));
  });

  return NextResponse.json({ items: rows, from: from.toISOString(), to: to.toISOString() });
});

export const POST = operatorRoute(async ({ body, userId, businessId, domain }) => {
  const input = bodySchema.parse(body);
  return await withBusinessTransaction(domain.db, { userId, businessId, actorType: "operator" }, async (tx) => {
    await requireBusinessMembership(tx, { userId, businessId });
    const now = new Date();
    const update: Record<string, unknown> = { status: input.status };
    if (input.status === "dismissed") {
      update.dismissedByUserId = userId;
      update.dismissedAt = now;
    } else if (input.status === "addressed") {
      update.addressedAt = now;
    }
    const [updated] = await tx.update(improvementRecommendations)
      .set(update)
      .where(and(eq(improvementRecommendations.id, input.id), eq(improvementRecommendations.businessId, businessId)))
      .returning();
    if (!updated) throw new Error("Recommendation not found.");
    return NextResponse.json({ id: updated.id, status: updated.status });
  });
});
