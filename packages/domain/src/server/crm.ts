import { and, desc, eq, gte, inArray, isNull, lte, sql, type SQL } from "drizzle-orm";

import { appointments, auditLogs, calls, contactNotes, contacts, conversations, enqueueOutbox, messages, services, withBusinessTransaction } from "@Callivio/db";
import { isLeadStage, OPEN_LEAD_STAGES, type LeadStage } from "@Callivio/shared";

import { requireBusinessMembership } from "../authz";
import type { DomainContext } from "./context";

const DAY_MS = 86_400_000;
const MAX_NOTE_LENGTH = 4_000;

/** The same last-interaction definition the contact directory uses. */
export function contactLastInteractionExpression(businessId: string): SQL<Date> {
  return sql<Date>`greatest(
    ${contacts.createdAt},
    (select max("crm_calls"."started_at") from "calls" as "crm_calls" where "crm_calls"."contact_id" = "contacts"."id" and "crm_calls"."business_id" = ${businessId}),
    (select max("crm_messages"."created_at") from "messages" as "crm_messages" where "crm_messages"."business_id" = ${businessId} and "crm_messages"."conversation_id" in (select "crm_conversations"."id" from "conversations" as "crm_conversations" where "crm_conversations"."business_id" = ${businessId} and "crm_conversations"."contact_id" = "contacts"."id")),
    (select max("crm_appointments"."starts_at") from "appointments" as "crm_appointments" where "crm_appointments"."contact_id" = "contacts"."id" and "crm_appointments"."business_id" = ${businessId} and "crm_appointments"."starts_at" <= now())
  )`;
}

/** Business-scoped overview. Every number is counted from real rows. */
export async function getCrmOverview(
  context: DomainContext,
  input: { userId: string; businessId: string; days?: number },
) {
  return await withBusinessTransaction(context.db, { ...input, actorType: "operator" }, async (tx) => {
    await requireBusinessMembership(tx, input);
    const days = Math.min(Math.max(Math.trunc(input.days ?? 30), 1), 365);
    const since = new Date(Date.now() - days * DAY_MS);
    const weekAgo = new Date(Date.now() - 7 * DAY_MS);
    const active = and(eq(contacts.businessId, input.businessId), isNull(contacts.archivedAt));
    const lastInteraction = contactLastInteractionExpression(input.businessId);
    const returning = sql`(select count(*) from "calls" as "crm_return_calls" where "crm_return_calls"."contact_id" = "contacts"."id" and "crm_return_calls"."business_id" = ${input.businessId}) + (select count(*) from "appointments" as "crm_return_appointments" where "crm_return_appointments"."contact_id" = "contacts"."id" and "crm_return_appointments"."business_id" = ${input.businessId}) >= 2`;

    const [totals, newer, returningRows, leadRows, upcomingRows, recentRows, followUpRows, stageRows] = await Promise.all([
      tx.select({ value: sql<number>`count(*)::int` }).from(contacts).where(active),
      tx.select({ value: sql<number>`count(*)::int` }).from(contacts).where(and(active, gte(contacts.createdAt, since))),
      tx.select({ value: sql<number>`count(*)::int` }).from(contacts).where(and(active, returning)),
      tx.select({ value: sql<number>`count(*)::int` }).from(contacts).where(and(active, inArray(contacts.leadStatus, [...OPEN_LEAD_STAGES]))),
      tx.select({ value: sql<number>`count(distinct "crm_upcoming"."contact_id")::int` }).from(sql`appointments as "crm_upcoming"`).where(and(sql`"crm_upcoming"."business_id" = ${input.businessId}`, sql`"crm_upcoming"."starts_at" > now()`, sql`"crm_upcoming"."status" not in ('canceled','completed','no_show')`)),
      tx.select({ value: sql<number>`count(*)::int` }).from(contacts).where(and(active, gte(lastInteraction, weekAgo))),
      tx.select({ value: sql<number>`count(*)::int` }).from(contacts).where(and(active, lte(contacts.followUpAt, new Date()), isNull(contacts.followUpDoneAt))),
      tx.select({ stage: contacts.leadStatus, value: sql<number>`count(*)::int` }).from(contacts).where(active).groupBy(contacts.leadStatus),
    ]);
    const number = (rows: Array<{ value: number }>) => Number(rows[0]?.value ?? 0);
    return {
      days,
      totalContacts: number(totals),
      newContacts: number(newer),
      returningCustomers: number(returningRows),
      leads: number(leadRows),
      upcomingAppointmentContacts: number(upcomingRows),
      recentlyContacted: number(recentRows),
      unresolvedFollowUps: number(followUpRows),
      stages: Object.fromEntries(stageRows.map((row) => [row.stage ?? "unset", Number(row.value)])),
    };
  });
}

function invalid(message: string, status = 400): Error {
  return Object.assign(new Error(message), { status, code: "invalid_crm_input" });
}

/** Change a contact's sales stage and/or follow-up, with an audit entry. */
export async function setContactLead(
  context: DomainContext,
  input: { userId: string; businessId: string; contactId: string; leadStatus?: LeadStage | null; followUpAt?: Date | null; followUpDoneAt?: Date | null },
): Promise<boolean> {
  if (input.leadStatus !== undefined && input.leadStatus !== null && !isLeadStage(input.leadStatus)) throw invalid("leadStatus is invalid.");
  if (input.leadStatus === undefined && input.followUpAt === undefined && input.followUpDoneAt === undefined) throw invalid("Send a leadStatus or follow-up field.");
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    await requireBusinessMembership(tx, input);
    const [current] = await tx.select({ id: contacts.id, leadStatus: contacts.leadStatus }).from(contacts)
      .where(and(eq(contacts.id, input.contactId), eq(contacts.businessId, input.businessId))).limit(1).for("update");
    if (!current) return false;
    const patch = {
      ...(input.leadStatus !== undefined ? { leadStatus: input.leadStatus } : {}),
      ...(input.followUpAt !== undefined ? { followUpAt: input.followUpAt, followUpDoneAt: input.followUpAt ? null : input.followUpDoneAt ?? null } : {}),
      ...(input.followUpDoneAt !== undefined && input.followUpAt === undefined ? { followUpDoneAt: input.followUpDoneAt } : {}),
      updatedAt: new Date(),
    };
    await tx.update(contacts).set(patch).where(and(eq(contacts.id, input.contactId), eq(contacts.businessId, input.businessId)));
    await tx.insert(auditLogs).values({ businessId: input.businessId, actorUserId: input.userId, eventType: "contact.lead_updated", entityType: "contact", entityId: input.contactId, payload: { from: current.leadStatus, to: input.leadStatus ?? null, followUpAt: input.followUpAt?.toISOString() ?? null } });
    await enqueueOutbox(tx, { topic: "realtime.publish", businessId: input.businessId, aggregateType: "contact", aggregateId: input.contactId, dedupeKey: `contact:${input.contactId}:lead:${Date.now()}`, payload: { type: "conversation.updated", entityId: input.contactId } });
    return true;
  });
}

/** Safe archive: historical calls, messages and appointments keep their contact. */
export async function archiveContact(
  context: DomainContext,
  input: { userId: string; businessId: string; contactId: string },
): Promise<boolean> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    await requireBusinessMembership(tx, input);
    const [updated] = await tx.update(contacts).set({ archivedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(contacts.id, input.contactId), eq(contacts.businessId, input.businessId), isNull(contacts.archivedAt)))
      .returning({ id: contacts.id });
    if (!updated) return false;
    await tx.insert(auditLogs).values({ businessId: input.businessId, actorUserId: input.userId, eventType: "contact.archived", entityType: "contact", entityId: input.contactId, payload: {} });
    await enqueueOutbox(tx, { topic: "realtime.publish", businessId: input.businessId, aggregateType: "contact", aggregateId: input.contactId, dedupeKey: `contact:${input.contactId}:archived`, payload: { type: "conversation.updated", entityId: input.contactId } });
    return true;
  });
}

/** Records an authorized CSV export so it can be reviewed in the audit trail. */
export async function recordContactExport(
  context: DomainContext,
  input: { userId: string; businessId: string; count: number; fields: string[] },
): Promise<void> {
  await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    await requireBusinessMembership(tx, input);
    await tx.insert(auditLogs).values({ businessId: input.businessId, actorUserId: input.userId, eventType: "contact.exported", entityType: "contact", entityId: null, payload: { count: input.count, fields: input.fields } });
  });
}

/** Restores an archived contact to the directory without changing its history. */
export async function restoreContact(
  context: DomainContext,
  input: { userId: string; businessId: string; contactId: string },
): Promise<boolean> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    await requireBusinessMembership(tx, input);
    const [updated] = await tx.update(contacts).set({ archivedAt: null, updatedAt: new Date() })
      .where(and(eq(contacts.id, input.contactId), eq(contacts.businessId, input.businessId)))
      .returning({ id: contacts.id });
    if (!updated) return false;
    await tx.insert(auditLogs).values({ businessId: input.businessId, actorUserId: input.userId, eventType: "contact.restored", entityType: "contact", entityId: input.contactId, payload: {} });
    return true;
  });
}

function noteBody(value: unknown): string {
  if (typeof value !== "string" || value.trim().length < 1 || value.trim().length > MAX_NOTE_LENGTH) throw invalid("Note content must be between 1 and 4000 characters.");
  return value.trim();
}

export async function listContactNotes(
  context: DomainContext,
  input: { userId: string; businessId: string; contactId: string },
) {
  return await withBusinessTransaction(context.db, { ...input, actorType: "operator" }, async (tx) => {
    await requireBusinessMembership(tx, input);
    return await tx.select({ id: contactNotes.id, body: contactNotes.body, authorUserId: contactNotes.authorUserId, createdAt: contactNotes.createdAt, updatedAt: contactNotes.updatedAt })
      .from(contactNotes).where(and(eq(contactNotes.businessId, input.businessId), eq(contactNotes.contactId, input.contactId)))
      .orderBy(desc(contactNotes.createdAt)).limit(100);
  });
}

export async function createContactNote(
  context: DomainContext,
  input: { userId: string; businessId: string; contactId: string; body: string },
) {
  const body = noteBody(input.body);
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    await requireBusinessMembership(tx, input);
    const [contact] = await tx.select({ id: contacts.id }).from(contacts).where(and(eq(contacts.id, input.contactId), eq(contacts.businessId, input.businessId))).limit(1);
    if (!contact) return null;
    const inserted = await tx.insert(contactNotes).values({ businessId: input.businessId, contactId: input.contactId, authorUserId: input.userId, body }).returning({ id: contactNotes.id, body: contactNotes.body, createdAt: contactNotes.createdAt, updatedAt: contactNotes.updatedAt });
    const note = inserted[0]!;
    await tx.insert(auditLogs).values({ businessId: input.businessId, actorUserId: input.userId, eventType: "contact_note.created", entityType: "contact", entityId: input.contactId, payload: { noteId: note.id } });
    return note;
  });
}

export async function updateContactNote(
  context: DomainContext,
  input: { userId: string; businessId: string; contactId: string; noteId: string; body: string },
): Promise<boolean> {
  const body = noteBody(input.body);
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    await requireBusinessMembership(tx, input);
    const [note] = await tx.select({ id: contactNotes.id, authorUserId: contactNotes.authorUserId }).from(contactNotes)
      .where(and(eq(contactNotes.id, input.noteId), eq(contactNotes.contactId, input.contactId), eq(contactNotes.businessId, input.businessId))).limit(1).for("update");
    if (!note) return false;
    // Authors can correct their own notes; other staff need an admin role.
    if (note.authorUserId !== input.userId) await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId, minimumRole: "business_admin" });
    await tx.update(contactNotes).set({ body, updatedAt: new Date() }).where(eq(contactNotes.id, input.noteId));
    await tx.insert(auditLogs).values({ businessId: input.businessId, actorUserId: input.userId, eventType: "contact_note.updated", entityType: "contact", entityId: input.contactId, payload: { noteId: input.noteId } });
    return true;
  });
}

export type TimelineEvent = {
  id: string;
  type: "call" | "message" | "appointment" | "note" | "lead";
  at: string;
  title: string;
  detail: string | null;
  href: string | null;
  contactId: string | null;
  contactName: string | null;
};

/** Real activity from calls, messages, appointments, notes and lead changes. */
export async function getContactTimeline(
  context: DomainContext,
  input: { userId: string; businessId: string; contactId?: string; limit?: number },
): Promise<TimelineEvent[]> {
  return await withBusinessTransaction(context.db, { ...input, actorType: "operator" }, async (tx) => {
    await requireBusinessMembership(tx, input);
    const limit = Math.min(Math.max(Math.trunc(input.limit ?? 100), 1), 200);
    const contactFilter = input.contactId ? eq(contacts.id, input.contactId) : undefined;
    const [callRows, messageRows, appointmentRows, auditRows, noteRows] = await Promise.all([
      tx.select({ id: calls.id, at: calls.startedAt, status: calls.status, disposition: calls.disposition, contactId: calls.contactId, contactName: contacts.name }).from(calls)
        .innerJoin(contacts, and(eq(contacts.id, calls.contactId), eq(contacts.businessId, input.businessId)))
        .where(and(eq(calls.businessId, input.businessId), input.contactId ? eq(calls.contactId, input.contactId) : undefined)).orderBy(desc(calls.startedAt)).limit(limit),
      tx.select({ id: messages.id, at: messages.createdAt, direction: messages.direction, channel: messages.channel, body: messages.body, contactId: conversations.contactId, contactName: contacts.name }).from(messages)
        .innerJoin(conversations, and(eq(conversations.id, messages.conversationId), eq(conversations.businessId, input.businessId)))
        .innerJoin(contacts, and(eq(contacts.id, conversations.contactId), eq(contacts.businessId, input.businessId)))
        .where(and(eq(messages.businessId, input.businessId), input.contactId ? eq(conversations.contactId, input.contactId) : undefined)).orderBy(desc(messages.createdAt)).limit(limit),
      tx.select({ id: appointments.id, at: appointments.createdAt, status: appointments.status, startsAt: appointments.startsAt, serviceName: services.name, contactId: appointments.contactId, contactName: contacts.name }).from(appointments)
        .innerJoin(services, and(eq(services.id, appointments.serviceId), eq(services.businessId, input.businessId)))
        .innerJoin(contacts, and(eq(contacts.id, appointments.contactId), eq(contacts.businessId, input.businessId)))
        .where(and(eq(appointments.businessId, input.businessId), input.contactId ? eq(appointments.contactId, input.contactId) : undefined)).orderBy(desc(appointments.createdAt)).limit(limit),
      tx.select({ id: auditLogs.id, at: auditLogs.createdAt, eventType: auditLogs.eventType, entityId: auditLogs.entityId, contactId: contacts.id, contactName: contacts.name }).from(auditLogs)
        .innerJoin(contacts, and(eq(contacts.businessId, auditLogs.businessId), eq(contacts.id, auditLogs.entityId)))
        .where(and(eq(auditLogs.businessId, input.businessId), inArray(auditLogs.eventType, ["contact.lead_updated", "contact.archived"]), contactFilter))
        .orderBy(desc(auditLogs.createdAt)).limit(limit),
      tx.select({ id: contactNotes.id, at: contactNotes.createdAt, body: contactNotes.body, contactId: contactNotes.contactId, contactName: contacts.name }).from(contactNotes)
        .innerJoin(contacts, and(eq(contacts.id, contactNotes.contactId), eq(contacts.businessId, input.businessId)))
        .where(and(eq(contactNotes.businessId, input.businessId), input.contactId ? eq(contactNotes.contactId, input.contactId) : undefined)).orderBy(desc(contactNotes.createdAt)).limit(limit),
    ]);
    const events: TimelineEvent[] = [
      ...callRows.map((row) => ({ id: `call:${row.id}`, type: "call" as const, at: row.at.toISOString(), title: row.disposition ? `Call · ${row.disposition}` : `Call · ${row.status}`, detail: null, href: `/inbox?call=${row.id}`, contactId: row.contactId, contactName: row.contactName })),
      ...messageRows.map((row) => ({ id: `message:${row.id}`, type: "message" as const, at: row.at.toISOString(), title: row.direction === "outbound" ? "Outbound message" : "Inbound message", detail: row.body?.slice(0, 160) ?? null, href: row.contactId ? `/contacts/${row.contactId}` : null, contactId: row.contactId, contactName: row.contactName })),
      ...appointmentRows.map((row) => ({ id: `appointment:${row.id}`, type: "appointment" as const, at: row.at.toISOString(), title: `Appointment · ${row.serviceName ?? "Service"}`, detail: row.status, href: `/appointments`, contactId: row.contactId, contactName: row.contactName })),
      ...auditRows.map((row) => ({ id: `lead:${row.id}`, type: "lead" as const, at: row.at.toISOString(), title: row.eventType === "contact.archived" ? "Contact archived" : "Lead status updated", detail: null, href: row.contactId ? `/contacts/${row.contactId}` : null, contactId: row.contactId, contactName: row.contactName })),
      ...noteRows.map((row) => ({ id: `note:${row.id}`, type: "note" as const, at: row.at.toISOString(), title: "Internal note", detail: row.body.slice(0, 160), href: row.contactId ? `/contacts/${row.contactId}` : null, contactId: row.contactId, contactName: row.contactName })),
    ];
    return events.sort((left, right) => right.at.localeCompare(left.at)).slice(0, limit);
  });
}

/**
 * The only caller-facing CRM signal: a boolean derived from the verified caller
 * number. No name, notes, appointments or other customer data leave the server.
 */
export async function getCallerContextForAgent(
  context: DomainContext,
  input: { businessId: string; phone: string },
): Promise<{ returningCustomer: boolean }> {
  if (!input.phone) return { returningCustomer: false };
  return await withBusinessTransaction(context.db, { businessId: input.businessId, actorType: "worker" }, async (tx) => {
    const [row] = await tx.select({ id: contacts.id }).from(contacts)
      .where(and(eq(contacts.businessId, input.businessId), eq(contacts.phone, input.phone), isNull(contacts.archivedAt))).limit(1);
    if (!row) return { returningCustomer: false };
    const [callsRow, appointmentRow] = await Promise.all([
      tx.select({ value: sql<number>`count(*)::int` }).from(calls).where(and(eq(calls.businessId, input.businessId), eq(calls.contactId, row.id))),
      tx.select({ value: sql<number>`count(*)::int` }).from(appointments).where(and(eq(appointments.businessId, input.businessId), eq(appointments.contactId, row.id))),
    ]);
    return { returningCustomer: Number(callsRow[0]?.value ?? 0) > 1 || Number(appointmentRow[0]?.value ?? 0) > 0 };
  });
}
