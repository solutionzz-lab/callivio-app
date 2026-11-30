import { NextResponse } from "next/server";
import { z } from "zod";

import { FEEDBACK_RECOVERY_STATUSES, updateServiceRecovery } from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  caseId: z.uuid(),
  status: z.enum(FEEDBACK_RECOVERY_STATUSES).optional(),
  assigneeUserId: z.uuid().nullable().optional(),
  resolution: z.string().max(5000).nullable().optional(),
}).strict();

/** Service recovery for negative feedback. No customer contact is initiated here. */
export const PATCH = operatorRoute(async ({ body, userId, businessId, domain }) => {
  const input = bodySchema.parse(body);
  return NextResponse.json(await updateServiceRecovery(domain, {
    userId, businessId, caseId: input.caseId,
    ...(input.status ? { status: input.status } : {}),
    ...(input.assigneeUserId !== undefined ? { assigneeUserId: input.assigneeUserId } : {}),
    ...(input.resolution !== undefined ? { resolution: input.resolution } : {}),
  }));
});