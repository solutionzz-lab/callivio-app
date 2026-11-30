import { NextResponse } from "next/server";

import { getInboxSummary } from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Counts from the existing call, conversation, contact and team-state records. */
export const GET = operatorRoute(async ({ userId, businessId, domain }) => {
  return NextResponse.json(await getInboxSummary(domain, { userId, businessId }));
});
