import { NextResponse } from "next/server";

import { getNumberForwardingStatus } from "@Callivio/domain";
import { jsonError } from "@/lib/api-helpers";
import { operatorRoute } from "@/lib/operator-request";

export const dynamic = "force-dynamic";

export const GET = operatorRoute<{ phoneNumberId: string }>(async ({ userId, businessId, domain }, { phoneNumberId }) => {
  const status = await getNumberForwardingStatus(domain, { userId, businessId, phoneNumberId });
  return status ? NextResponse.json(status) : jsonError("Phone number not found.", 404, "not_found");
});
