import { NextResponse } from "next/server";
import { z } from "zod";

import {
  RECOVERY_PRIORITIES, RECOVERY_STATUSES, recordRecoveryAttempt, updateRecoveryOpportunity,
} from "@Callivio/domain";
import { isUuid } from "@Callivio/shared";
import { jsonError } from "@/lib/api-helpers";
import { operatorRoute } from "@/lib/operator-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  status: z.enum(RECOVERY_STATUSES).optional(),
  assigneeUserId: z.uuid().nullable().optional(),
  priority: z.enum(RECOVERY_PRIORITIES).optional(),
  note: z.string().max(5000).nullable().optional(),
  nextActionAt: z.iso.datetime().nullable().optional(),
  attempt: z.object({ channel: z.enum(["sms", "email", "staff_call"]), body: z.string().max(1600).nullable().optional() }).optional(),
}).strict();

/** A manual action on one opportunity: assign, schedule, close, note or attempt. */
export const PATCH = operatorRoute<{ id: string }>(async ({ body, userId, businessId, domain }, { id }) => {
  if (!isUuid(id)) return jsonError("Opportunity not found.", 404, "not_found");
  const input = bodySchema.parse(body);
  if (input.attempt) {
    const result = await recordRecoveryAttempt(domain, {
      userId, businessId, opportunityId: id, channel: input.attempt.channel, body: input.attempt.body ?? null,
    });
    return NextResponse.json(result);
  }
  const updated = await updateRecoveryOpportunity(domain, {
    id, userId, businessId,
    ...(input.status ? { status: input.status } : {}),
    ...(input.assigneeUserId !== undefined ? { assigneeUserId: input.assigneeUserId } : {}),
    ...(input.priority ? { priority: input.priority } : {}),
    ...(input.note !== undefined ? { note: input.note } : {}),
    ...(input.nextActionAt !== undefined ? { nextActionAt: input.nextActionAt ? new Date(input.nextActionAt) : null } : {}),
  });
  return NextResponse.json({ id: updated.id, status: updated.status });
});