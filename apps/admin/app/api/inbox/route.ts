import { NextResponse } from "next/server";
import { z } from "zod";

import { inboxChannels, INBOX_STATUSES, listInboxItems, MAX_INBOX_ITEMS } from "@Callivio/domain";
import { instagramConfigured } from "@/lib/instagram-oauth";
import { operatorRoute } from "@/lib/operator-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  channel: z.enum(inboxChannels).optional(),
  agentId: z.uuid().optional(),
  search: z.string().max(120).optional(),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(MAX_INBOX_ITEMS).optional(),
  view: z.string().max(32).optional(),
  status: z.enum(INBOX_STATUSES).optional(),
  assigneeId: z.uuid().optional(),
  unread: z.enum(["true", "false"]).optional(),
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
});

/** Calls, texts, website chats and Instagram threads in one list, newest first, with the business's active agents and whether Instagram is offered. */
export const GET = operatorRoute(async ({ request, userId, businessId, domain }) => {
  const params = new URL(request.url).searchParams;
  const query = querySchema.parse(Object.fromEntries(["channel", "agentId", "search", "cursor", "limit", "view", "status", "assigneeId", "unread", "from", "to"].flatMap((name) => {
    const value = params.get(name);
    return value ? [[name, value]] : [];
  })));
  const page = await listInboxItems(domain, {
    userId,
    businessId,
    ...query,
    unread: query.unread === undefined ? undefined : query.unread === "true",
    from: query.from ? new Date(query.from) : undefined,
    to: query.to ? new Date(query.to) : undefined,
  });
  // The Instagram filter shows once this server has a Meta app. The Inbox is activity, so it needs nothing from the setup-only Integrations routes.
  return NextResponse.json({ ...page, instagramOffered: instagramConfigured() });
});

