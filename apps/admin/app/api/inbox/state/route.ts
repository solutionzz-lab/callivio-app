import { NextResponse } from "next/server";
import { z } from "zod";

import {
  findInboxStateInTransaction,
  INBOX_PRIORITIES,
  INBOX_STATUSES,
  parseInboxSource,
  updateInboxConversation,
} from "@Callivio/domain";
import { withBusinessTransaction } from "@Callivio/db";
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

/** A conversation's team state, without creating one for a read. */
export const GET = operatorRoute(async ({ request, userId, businessId, domain }) => {
  const query = sourceSchema.parse(Object.fromEntries(new URL(request.url).searchParams));
  const source = sourceOf(query);
  const state = await withBusinessTransaction(domain.db, { userId, businessId, actorType: "operator" }, async (tx) => await findInboxStateInTransaction(tx, { businessId, source }));
  return NextResponse.json({ state });
});

/** Applies one assignment, status, read or priority change. Every write is authorized and audited. */
export const PATCH = operatorRoute(async ({ body, userId, businessId, domain }) => {
  const input = z.object({
    conversationId: z.uuid().optional(),
    callId: z.uuid().optional(),
    assigneeUserId: z.uuid().nullable().optional(),
    status: z.enum(INBOX_STATUSES).optional(),
    unread: z.enum(["read", "unread"]).optional(),
    priority: z.enum(INBOX_PRIORITIES).nullable().optional(),
  }).strict().refine((value) => Boolean(value.conversationId) !== Boolean(value.callId), "Name exactly one conversation or call.")
    .refine((value) => value.assigneeUserId !== undefined || value.status || value.unread || value.priority !== undefined, "Name at least one change.")
    .parse(body);
  const source = sourceOf(input);
  const state = await updateInboxConversation(domain, {
    userId, businessId, source,
    ...(input.assigneeUserId !== undefined ? { assigneeUserId: input.assigneeUserId } : {}),
    ...(input.status ? { status: input.status } : {}),
    ...(input.unread ? { unread: input.unread } : {}),
    ...(input.priority !== undefined ? { priority: input.priority } : {}),
  });
  return NextResponse.json({ state });
});
