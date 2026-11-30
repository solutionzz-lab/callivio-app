import { NextResponse } from "next/server";

import { getCrmOverview } from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const dynamic = "force-dynamic";

export const GET = operatorRoute(async ({ request, userId, businessId, domain }) => {
  const days = Number(new URL(request.url).searchParams.get("days") ?? 30);
  return NextResponse.json(await getCrmOverview(domain, { userId, businessId, days: Number.isFinite(days) ? days : 30 }));
});
