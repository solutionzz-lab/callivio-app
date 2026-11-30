import { NextResponse } from "next/server";
import { z } from "zod";

import { createFeedbackRequest, FEEDBACK_CHANNELS, INTERACTION_TYPES, sendFeedbackRequest } from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  interactionType: z.enum(INTERACTION_TYPES),
  interactionId: z.uuid(),
  contactId: z.uuid(),
  channel: z.enum(FEEDBACK_CHANNELS),
  send: z.boolean().optional(),
}).strict();

/** Creates a feedback request for an eligible interaction; sends only on explicit request. */
export const POST = operatorRoute(async ({ body, userId, businessId, domain }) => {
  const input = bodySchema.parse(body);
  const created = await createFeedbackRequest(domain, {
    userId, businessId, interactionType: input.interactionType, interactionId: input.interactionId,
    contactId: input.contactId, channel: input.channel,
  });
  if (!created) return NextResponse.json({ created: false });
  if (!input.send || !created.token) return NextResponse.json({ created: created.created, id: created.id, tokenCreated: Boolean(created.token) });
  const sent = await sendFeedbackRequest(domain, { userId, businessId, requestId: created.id, token: created.token });
  return NextResponse.json({ created: created.created, ...sent });
});