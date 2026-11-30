import { NextResponse } from "next/server";

import { getTeamActivity } from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const dynamic = "force-dynamic";

export const GET = operatorRoute(async ({ request, userId, businessId, domain }) => {
  const limit = Number(new URL(request.url).searchParams.get("limit") ?? 50);
  return NextResponse.json({ events: await getTeamActivity(domain, { userId, businessId, limit: Number.isFinite(limit) ? limit : 50 }) });
});
