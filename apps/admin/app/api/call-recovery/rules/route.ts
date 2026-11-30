import { NextResponse } from "next/server";
import { z } from "zod";

import { getRecoveryRulesInTransaction, saveRecoveryRules } from "@Callivio/domain";
import { withBusinessTransaction } from "@Callivio/db";
import { operatorRoute } from "@/lib/operator-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  enabled: z.boolean().optional(),
  qualifyDispositions: z.array(z.string().min(1).max(120)).max(20).optional(),
  followUpChannel: z.enum(["none", "sms", "email"]).optional(),
  waitMinutes: z.number().int().min(0).max(10080).optional(),
  maxAttempts: z.number().int().min(0).max(5).optional(),
  retryWindowStartHour: z.number().int().min(0).max(23).optional(),
  retryWindowEndHour: z.number().int().min(0).max(23).optional(),
  notifyStaff: z.boolean().optional(),
  templateId: z.uuid().nullable().optional(),
}).strict();

/** The business's recovery rules. Automation stays off until an owner enables it. */
export const GET = operatorRoute(async ({ userId, businessId, domain }) => {
  const rules = await withBusinessTransaction(domain.db, { userId, businessId, actorType: "operator" }, async (tx) => await getRecoveryRulesInTransaction(tx, businessId));
  return NextResponse.json({ rules });
});

export const PATCH = operatorRoute(async ({ body, userId, businessId, domain }) => {
  const input = bodySchema.parse(body);
  const rules = await saveRecoveryRules(domain, {
    userId,
    businessId,
    ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
    ...(input.qualifyDispositions ? { qualifyDispositions: input.qualifyDispositions } : {}),
    ...(input.followUpChannel ? { followUpChannel: input.followUpChannel } : {}),
    ...(input.waitMinutes !== undefined ? { waitMinutes: input.waitMinutes } : {}),
    ...(input.maxAttempts !== undefined ? { maxAttempts: input.maxAttempts } : {}),
    ...(input.retryWindowStartHour !== undefined ? { retryWindowStartHour: input.retryWindowStartHour } : {}),
    ...(input.retryWindowEndHour !== undefined ? { retryWindowEndHour: input.retryWindowEndHour } : {}),
    ...(input.notifyStaff !== undefined ? { notifyStaff: input.notifyStaff } : {}),
    ...(input.templateId !== undefined ? { templateId: input.templateId } : {}),
  });
  return NextResponse.json({ rules });
});