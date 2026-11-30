import { NextResponse } from "next/server";
import { z } from "zod";

import { getVoiceIntelligenceDashboard } from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
});

/** Voice Intelligence dashboard summary from real call records. */
export const GET = operatorRoute(async ({ request, userId, businessId, domain }) => {
  const params = new URL(request.url).searchParams;
  const query = querySchema.parse(Object.fromEntries(["from", "to"].flatMap((name) => {
    const value = params.get(name);
    return value ? [[name, value]] : [];
  })));
  const now = new Date();
  const from = query.from ? new Date(query.from) : new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const to = query.to ? new Date(query.to) : now;
  const summary = await getVoiceIntelligenceDashboard(domain, { userId, businessId, from, to });
  return NextResponse.json({ ...summary, from: from.toISOString(), to: to.toISOString() });
});
