import { NextResponse } from "next/server";
import { z } from "zod";

import { getInboxCustomerContext, parseInboxSource } from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  conversationId: z.uuid().optional(),
  callId: z.uuid().optional(),
}).refine((value) => Boolean(value.conversationId) !== Boolean(value.callId), "Name exactly one conversation or call.");

/** CRM and appointment context for an open inbox item. */
export const GET = operatorRoute(async ({ request, userId, businessId, domain }) => {
  const query = querySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
  const source = query.conversationId ? { kind: "conversation" as const, id: query.conversationId } : { kind: "call" as const, id: query.callId! };
  if (!parseInboxSource(`${source.kind}:${source.id}`)) throw new Error("Invalid inbox source.");
  return NextResponse.json(await getInboxCustomerContext(domain, { userId, businessId, source }));
});
