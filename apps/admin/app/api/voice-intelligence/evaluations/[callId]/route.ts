import { NextResponse } from "next/server";
import { z } from "zod";

import {
  getCallEvaluation, reviewCallEvaluation,
} from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  overallScore: z.coerce.number().int().min(0).max(100).optional(),
  reviewStatus: z.enum(["pending", "reviewed", "needs_improvement", "escalated", "not_applicable"]).optional(),
  notes: z.string().max(5000).optional().nullable(),
});

/** GET an evaluation with its dimensions; POST to review/correct it. */
export const GET = operatorRoute<{ callId: string }>(async ({ userId, businessId, domain }, { callId }) => {
  const result = await getCallEvaluation(domain, { userId, businessId, callId });
  return NextResponse.json(result);
});

export const POST = operatorRoute<{ callId: string }>(async ({ body, userId, businessId, domain }, { callId }) => {
  const input = bodySchema.parse(body);
  const result = await reviewCallEvaluation(domain, {
    userId, businessId, callId,
    ...(input.overallScore !== undefined ? { overallScore: input.overallScore } : {}),
    ...(input.reviewStatus !== undefined ? { reviewStatus: input.reviewStatus } : {}),
    notes: input.notes ?? null,
  });
  return NextResponse.json(result);
});
