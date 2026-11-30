import { NextResponse } from "next/server";
import { z } from "zod";

import { createInboxNote, listInboxEvents, parseInboxSource } from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const sourceSchema = z.object({
  conversationId: z.uuid().optional(),
  callId: z.uuid().optional(),
}).refine((value) => Boolean(value.conversationId) !== Boolean(value.callId), "Name exactly one conversation or call.");

function sourceOf(value: z.infer<typeof sourceSchema>) {
  const source = value.conversationId ? { kind: "conversation" as const, id: value.conversationId } : { kind: "call" as const, id: value.callId! };
  if (!parseInboxSource(`${source.kind}:${source.id}`)) throw new Error("Invalid inbox source.");
  return source;
}

/** Staff-only timeline for one call or conversation. */
export const GET = operatorRoute(async ({ request, userId, businessId, domain }) => {
  const query = sourceSchema.parse(Object.fromEntries(new URL(request.url).searchParams));
  const events = await listInboxEvents(domain, { userId, businessId, source: sourceOf(query) });
  return NextResponse.json({ events });
});

/** Saves an internal note. Notes never enter customer-visible messages or transcripts. */
export const POST = operatorRoute(async ({ body, userId, businessId, domain }) => {
  const input = sourceSchema.extend({ body: z.string().min(1).max(5000) }).strict().parse(body);
  const event = await createInboxNote(domain, { userId, businessId, source: sourceOf(input), body: input.body });
  return NextResponse.json({ event }, { status: 201 });
});
