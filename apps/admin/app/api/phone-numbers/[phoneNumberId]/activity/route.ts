import { NextResponse } from "next/server";

import { getPhoneNumberActivity } from "@Callivio/domain";
import { jsonError } from "@/lib/api-helpers";
import { operatorRoute } from "@/lib/operator-request";

export const dynamic = "force-dynamic";

export const GET = operatorRoute<{ phoneNumberId: string }>(async ({ userId, businessId, domain }, { phoneNumberId }) => {
  const events = await getPhoneNumberActivity(domain, { userId, businessId, phoneNumberId });
  return events ? NextResponse.json({ events }) : jsonError("Phone number not found.", 404, "not_found");
});
