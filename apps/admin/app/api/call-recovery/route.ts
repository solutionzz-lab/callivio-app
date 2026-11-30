import { NextResponse } from "next/server";
import { z } from "zod";

import { listRecoveryOpportunities, RECOVERY_CATEGORIES, RECOVERY_STATUSES } from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  status: z.enum(RECOVERY_STATUSES).optional(),
  category: z.enum(RECOVERY_CATEGORIES).optional(),
  assigneeId: z.uuid().optional(),
  search: z.string().max(120).optional(),
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  cursor: z.string().max(40).optional(),
});

/** Missed-call recovery opportunities, newest first, with server-side filters. */
export const GET = operatorRoute(async ({ request, userId, businessId, domain }) => {
  const params = new URL(request.url).searchParams;
  const query = querySchema.parse(Object.fromEntries(["status", "category", "assigneeId", "search", "from", "to", "limit", "cursor"].flatMap((name) => {
    const value = params.get(name);
    return value ? [[name, value]] : [];
  })));
  const page = await listRecoveryOpportunities(domain, {
    userId,
    businessId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.category ? { category: query.category } : {}),
    ...(query.assigneeId ? { assigneeId: query.assigneeId } : {}),
    ...(query.search ? { search: query.search } : {}),
    ...(query.from ? { from: new Date(query.from) } : {}),
    ...(query.to ? { to: new Date(query.to) } : {}),
    ...(query.limit ? { limit: query.limit } : {}),
    ...(query.cursor ? { cursor: query.cursor } : {}),
  });
  return NextResponse.json(page);
});