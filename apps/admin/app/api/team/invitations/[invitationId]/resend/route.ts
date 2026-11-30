import { NextResponse } from "next/server";

import { resendInvitation } from "@Callivio/domain";
import { jsonError } from "@/lib/api-helpers";
import { operatorRoute } from "@/lib/operator-request";

export const dynamic = "force-dynamic";

export const POST = operatorRoute<{ invitationId: string }>(async ({ userId, businessId, domain }, { invitationId }) => {
  const result = await resendInvitation(domain, { userId, businessId, invitationId });
  if (!result) return jsonError("Invitation not found, expired, or already resolved.", 409, "invitation_unavailable");
  return NextResponse.json(result);
});
