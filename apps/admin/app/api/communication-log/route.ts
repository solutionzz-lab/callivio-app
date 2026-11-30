import { and, desc, eq, gte, ilike, lte, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";

import { contacts, conversations, messages, widgetVisitors } from "@Callivio/db";
import { hasMinimumRole } from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const dynamic = "force-dynamic";

/** Tenant-scoped communication records. Full message bodies require an admin role. */
export const GET = operatorRoute(async ({ request, businessId, transaction }) => transaction(async (tx, role) => {
  const url = new URL(request.url);
  const optional = (key: string) => url.searchParams.get(key) ?? undefined;
  const limit = Math.min(Math.max(Math.trunc(Number(url.searchParams.get("limit") ?? 50)), 1), 100);
  const offset = Math.max(Math.trunc(Number(url.searchParams.get("offset") ?? 0)), 0);
  const search = optional("search")?.trim().slice(0, 120);
  const conditions = [eq(messages.businessId, businessId)];
  if (search) conditions.push(or(ilike(contacts.name, `%${search}%`), ilike(contacts.phone, `%${search}%`), ilike(messages.body, `%${search}%`))!);
  if (optional("channel")) conditions.push(eq(messages.channel, optional("channel")!));
  if (optional("status")) conditions.push(eq(messages.status, optional("status")!));
  if (optional("direction")) conditions.push(eq(messages.direction, optional("direction")!));
  if (optional("from")) { const from = new Date(optional("from")!); if (!Number.isNaN(from.getTime())) conditions.push(gte(messages.createdAt, from)); }
  if (optional("to")) { const to = new Date(optional("to")!); if (!Number.isNaN(to.getTime())) conditions.push(lte(messages.createdAt, to)); }
  const filter = and(...conditions);
  const canSeeBody = hasMinimumRole(role, "business_admin");
  const rows = await tx.select({
    id: messages.id,
    channel: messages.channel,
    direction: messages.direction,
    status: messages.status,
    providerStatus: messages.providerStatus,
    providerMessageId: messages.providerMessageId,
    senderRole: messages.senderRole,
    createdAt: messages.createdAt,
    body: messages.body,
    contactId: contacts.id,
    contactName: contacts.name,
    contactPhone: contacts.phone,
    visitorName: widgetVisitors.name,
  }).from(messages)
    .innerJoin(conversations, eq(messages.conversationId, conversations.id))
    .leftJoin(contacts, eq(contacts.id, conversations.contactId))
    .leftJoin(widgetVisitors, eq(widgetVisitors.id, conversations.widgetVisitorId))
    .where(filter).orderBy(desc(messages.createdAt)).limit(limit + 1).offset(offset);
  const [total] = await tx.select({ count: sql<number>`count(*)::int` }).from(messages)
    .innerJoin(conversations, eq(messages.conversationId, conversations.id))
    .leftJoin(contacts, eq(contacts.id, conversations.contactId))
    .leftJoin(widgetVisitors, eq(widgetVisitors.id, conversations.widgetVisitorId))
    .where(filter);
  return NextResponse.json({
    records: rows.slice(0, limit).map((row) => ({
      id: row.id,
      channel: row.channel,
      direction: row.direction,
      status: row.status,
      providerStatus: row.providerStatus,
      providerMessageId: row.providerMessageId,
      senderRole: row.senderRole,
      createdAt: row.createdAt,
      contactId: row.contactId,
      contactName: row.contactName,
      contactPhone: row.contactPhone,
      visitorName: row.visitorName,
      ...(canSeeBody ? { body: row.body } : {}),
    })),
    pagination: { limit, offset, total: Number(total?.count ?? 0), hasNext: rows.length > limit },
  });
}));
