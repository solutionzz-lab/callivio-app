import { NextResponse } from "next/server";

import { getContactTimeline } from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const dynamic = "force-dynamic";

export const GET = operatorRoute(async ({ request, userId, businessId, domain }) => {
  const contactId = new URL(request.url).searchParams.get("contactId") ?? undefined;
  return NextResponse.json({ events: await getContactTimeline(domain, { userId, businessId, ...(contactId ? { contactId } : {}), limit: 100 }) });
});
