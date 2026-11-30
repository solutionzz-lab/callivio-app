import { NextResponse } from "next/server";
import { z } from "zod";

import { and, desc, eq, gte, ilike, lt, sql } from "drizzle-orm";

import { calls, callEvaluations, contacts, withBusinessTransaction } from "@Callivio/db";
import { requireBusinessMembership } from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
  search: z.string().max(120).optional(),
  agentId: z.uuid().optional(),
  status: z.string().max(32).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  cursor: z.string().max(200).optional(),
});

/** Lists calls for a business with their voice intelligence evaluation status. */
export const GET = operatorRoute(async ({ request, userId, businessId, domain }) => {
  const params = new URL(request.url).searchParams;
  const query = querySchema.parse(Object.fromEntries(["from", "to", "search", "agentId", "status", "limit", "cursor"].flatMap((name) => {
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
      eq(calls.businessId, businessId),
      gte(calls.startedAt, from),
      lt(calls.startedAt, to),
    ];
    if (query.search) {
      const pattern = `%${query.search}%`;
      conditions.push(ilike(contacts.name, pattern));
      conditions.push(ilike(contacts.phone, pattern));
      conditions.push(sql`${calls.providerCallId}::text ilike ${pattern}`);
    }
    if (query.agentId) conditions.push(eq(calls.agentId, query.agentId));
    if (query.status) conditions.push(eq(calls.status, query.status));

    const callRows = await tx.select({
      id: calls.id,
      startedAt: calls.startedAt,
      endedAt: calls.endedAt,
      status: calls.status,
      disposition: calls.disposition,
      transferState: calls.transferState,
      providerDurationSeconds: calls.providerDurationSeconds,
      contactName: contacts.name,
      contactPhone: contacts.phone,
      evaluationStatus: callEvaluations.status,
      evaluationScore: callEvaluations.overallScore,
    }).from(calls)
      .leftJoin(contacts, eq(calls.contactId, contacts.id))
      .leftJoin(callEvaluations, and(
        eq(callEvaluations.callId, calls.id),
        eq(callEvaluations.evaluationVersion, "voice-intelligence-v1"),
      ))
      .where(and(...conditions.filter(Boolean)))
      .orderBy(desc(calls.startedAt))
      .limit(limit + 1);

    const hasNextPage = callRows.length > limit;
    return { items: callRows.slice(0, limit), hasNextPage };
  });

  return NextResponse.json({
    items: rows.items.map((row) => ({
      id: row.id,
      startedAt: row.startedAt.toISOString(),
      endedAt: row.endedAt?.toISOString() ?? null,
      status: row.status,
      disposition: row.disposition,
      transferState: row.transferState,
      durationSeconds: row.providerDurationSeconds,
      contactName: row.contactName,
      contactPhone: row.contactPhone,
      evaluationStatus: row.evaluationStatus,
      evaluationScore: row.evaluationScore,
    })),
    hasNextPage: rows.hasNextPage,
  });
});
