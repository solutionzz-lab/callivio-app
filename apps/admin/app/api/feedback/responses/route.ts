import { NextResponse } from "next/server";
import { z } from "zod";

import { listFeedbackResponses, reviewFeedbackResponse } from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  rating: z.coerce.number().int().min(1).max(5).optional(),
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
  serviceId: z.uuid().optional(),
  status: z.enum(["new", "reviewed", "resolved"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

const bodySchema = z.object({
  responseId: z.uuid(),
  reviewStatus: z.enum(["reviewed", "resolved"]).optional(),
  sentiment: z.enum(["positive", "neutral", "negative", "mixed", "unclear"]).optional(),
  notes: z.string().max(5000).nullable().optional(),
  assigneeUserId: z.uuid().nullable().optional(),
}).strict();

/** Submitted feedback responses, newest first. */
export const GET = operatorRoute(async ({ request, userId, businessId, domain }) => {
  const params = new URL(request.url).searchParams;
  const query = querySchema.parse(Object.fromEntries(["rating", "from", "to", "serviceId", "status", "limit"].flatMap((name) => {
    const value = params.get(name);
    return value ? [[name, value]] : [];
  })));
  const items = await listFeedbackResponses(domain, {
    userId, businessId,
    ...(query.rating ? { rating: query.rating } : {}),
    ...(query.from ? { from: new Date(query.from) } : {}),
    ...(query.to ? { to: new Date(query.to) } : {}),
    ...(query.serviceId ? { serviceId: query.serviceId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.limit ? { limit: query.limit } : {}),
  });
  return NextResponse.json({ items });
});

/** Internal review action. The customer's original comment is preserved. */
export const PATCH = operatorRoute(async ({ body, userId, businessId, domain }) => {
  const input = bodySchema.parse(body);
  return NextResponse.json(await reviewFeedbackResponse(domain, {
    userId, businessId, responseId: input.responseId,
    ...(input.reviewStatus ? { reviewStatus: input.reviewStatus } : {}),
    ...(input.sentiment ? { sentiment: input.sentiment } : {}),
    ...(input.notes !== undefined ? { notes: input.notes } : {}),
    ...(input.assigneeUserId !== undefined ? { assigneeUserId: input.assigneeUserId } : {}),
  }));
});