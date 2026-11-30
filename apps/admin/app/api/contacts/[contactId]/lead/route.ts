import { NextResponse } from "next/server";

import { setContactLead } from "@Callivio/domain";
import { isLeadStage } from "@Callivio/shared";
import { jsonError } from "@/lib/api-helpers";
import { operatorRoute } from "@/lib/operator-request";

export const dynamic = "force-dynamic";

function optionalDate(value: unknown): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value !== "string") return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export const PATCH = operatorRoute<{ contactId: string }>(async ({ userId, businessId, body, domain }, { contactId }) => {
  if (body.leadStatus !== undefined && body.leadStatus !== null && !isLeadStage(body.leadStatus)) return jsonError("Invalid lead status.", 400, "invalid_request");
  const followUpAt = optionalDate(body.followUpAt);
  const followUpDoneAt = optionalDate(body.followUpDoneAt);
  if ((body.followUpAt !== undefined && followUpAt === undefined) || (body.followUpDoneAt !== undefined && followUpDoneAt === undefined)) return jsonError("Invalid follow-up date.", 400, "invalid_request");
  const updated = await setContactLead(domain, {
    userId,
    businessId,
    contactId,
    ...(body.leadStatus !== undefined ? { leadStatus: body.leadStatus } : {}),
    ...(followUpAt !== undefined ? { followUpAt } : {}),
    ...(followUpDoneAt !== undefined ? { followUpDoneAt } : {}),
  });
  if (!updated) return jsonError("Contact not found.", 404, "not_found");
  return NextResponse.json({ ok: true });
});
