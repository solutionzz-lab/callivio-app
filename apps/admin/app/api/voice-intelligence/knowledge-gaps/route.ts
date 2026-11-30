import { NextResponse } from "next/server";
import { z } from "zod";

import { and, desc, eq, gte, ilike, lt } from "drizzle-orm";

import { knowledgeGaps, withBusinessTransaction } from "@Callivio/db";
import { requireBusinessMembership } from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
  reviewStatus: z.enum(["pending", "reviewed", "addressed", "dismissed"]).optional(),
  search: z.string().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

/** Lists knowledge gaps detected from call transcripts. */
export const GET = operatorRoute(async ({ request, userId, businessId, domain }) => {
  const params = new URL(request.url).searchParams;
  const query = querySchema.parse(Object.fromEntries(["from", "to", "reviewStatus", "search", "limit"].flatMap((name) => {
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
      eq(knowledgeGaps.businessId, businessId),
      gte(knowledgeGaps.firstSeenAt, from),
      lt(knowledgeGaps.firstSeenAt, to),
    ];
    if (query.reviewStatus) conditions.push(eq(knowledgeGaps.reviewStatus, query.reviewStatus));
    if (query.search) {
      const pattern = `%${query.search}%`;
      conditions.push(ilike(knowledgeGaps.topic, pattern));
      conditions.push(ilike(knowledgeGaps.question, pattern));
    }

    const items = await tx.select({
      id: knowledgeGaps.id,
      callId: knowledgeGaps.callId,
      topic: knowledgeGaps.topic,
      question: knowledgeGaps.question,
      evidence: knowledgeGaps.evidence,
      occurrenceCount: knowledgeGaps.occurrenceCount,
      reviewStatus: knowledgeGaps.reviewStatus,
      reviewedByUserId: knowledgeGaps.reviewedByUserId,
      reviewedAt: knowledgeGaps.reviewedAt,
      suggestedImprovement: knowledgeGaps.suggestedImprovement,
      firstSeenAt: knowledgeGaps.firstSeenAt,
      lastSeenAt: knowledgeGaps.lastSeenAt,
    }).from(knowledgeGaps)
      .where(and(...conditions.filter(Boolean)))
      .orderBy(desc(knowledgeGaps.lastSeenAt))
      .limit(limit);

    return items.map((row) => ({
      id: row.id,
      callId: row.callId,
      topic: row.topic,
      question: row.question,
      evidence: row.evidence,
      occurrenceCount: row.occurrenceCount,
      reviewStatus: row.reviewStatus,
      reviewedByUserId: row.reviewedByUserId,
      reviewedAt: row.reviewedAt?.toISOString() ?? null,
      suggestedImprovement: row.suggestedImprovement,
      firstSeenAt: row.firstSeenAt.toISOString(),
      lastSeenAt: row.lastSeenAt.toISOString(),
    }));
  });

  return NextResponse.json({ items: rows, from: from.toISOString(), to: to.toISOString() });
});
