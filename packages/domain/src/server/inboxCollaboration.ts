import { and, desc, eq, gte, lt } from "drizzle-orm";

import {
  appointments,
  auditLogs,
  businessMemberships,
  calls,
  contacts,
  conversations,
  enqueueOutbox,
  inboxConversationEvents,
  inboxConversationStates,
  services,
  users,
  withBusinessTransaction,
  type DatabaseTransaction,
} from "@Callivio/db";

import { AuthorizationError, hasMinimumRole, requireBusinessMembership } from "../authz";
import type { AuthzRole } from "@Callivio/contracts";

import { postBusinessNotificationInTransaction } from "./businessNotifications";
import type { DomainContext } from "./context";

// Team metadata for calls and conversations. The source tables keep every
// customer-visible message, transcript and call detail; this module only
// assigns, labels and times the operator's work on them.

export const INBOX_STATUSES = ["open", "waiting_for_staff", "waiting_for_customer", "resolved", "archived"] as const;
export type InboxStatus = (typeof INBOX_STATUSES)[number];

export const INBOX_PRIORITIES = ["low", "normal", "high"] as const;
export type InboxPriority = (typeof INBOX_PRIORITIES)[number];

export const INBOX_ACTIONS = [
  "inbox.view",
  "inbox.conversations.assign",
  "inbox.conversations.resolve",
  "inbox.conversations.archive",
  "inbox.conversations.reply",
  "inbox.notes.create",
  "inbox.customer_context.view",
  "inbox.recordings.view",
  "inbox.analytics.view",
] as const;
export type InboxAction = (typeof INBOX_ACTIONS)[number];

const minimumRole: Record<InboxAction, AuthzRole> = {
  "inbox.view": "viewer",
  "inbox.conversations.assign": "scheduler",
  "inbox.conversations.resolve": "scheduler",
  "inbox.conversations.archive": "business_admin",
  "inbox.conversations.reply": "scheduler",
  "inbox.notes.create": "scheduler",
  "inbox.customer_context.view": "viewer",
  "inbox.recordings.view": "scheduler",
  "inbox.analytics.view": "business_admin",
};

/** Fine-grained inbox permission backed by the existing role rank. */
export function requireInboxPermission(role: AuthzRole, action: InboxAction): void {
  if (!hasMinimumRole(role, minimumRole[action])) throw new AuthorizationError();
}

export type InboxSource = { kind: "call" | "conversation"; id: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export function inboxSourceKey(source: InboxSource): string {
  return `${source.kind}:${source.id}`;
}

export function parseInboxSource(key: string): InboxSource | null {
  const match = /^(call|conversation):([0-9a-f-]{36})$/iu.exec(key);
  const kind = match?.[1];
  const id = match?.[2];
  if (!kind || !id || !UUID.test(id)) return null;
  return { kind: kind as InboxSource["kind"], id: id.toLowerCase() };
}

function sourceError(): Error {
  return Object.assign(new Error("The conversation is not in this business."), { status: 404, code: "inbox_source_not_found" });
}

type SourceRecord = { channel: string; activityAt: Date };

async function readInboxSource(tx: DatabaseTransaction, businessId: string, source: InboxSource): Promise<SourceRecord> {
  if (source.kind === "call") {
    const [row] = await tx.select({ transport: calls.transport, startedAt: calls.startedAt }).from(calls)
      .where(and(eq(calls.id, source.id), eq(calls.businessId, businessId))).limit(1);
    if (!row) throw sourceError();
    return { channel: row.transport.toLowerCase().includes("web") ? "web_call" : "phone_call", activityAt: row.startedAt };
  }
  const [row] = await tx.select({ channel: conversations.channel, updatedAt: conversations.updatedAt }).from(conversations)
    .where(and(eq(conversations.id, source.id), eq(conversations.businessId, businessId))).limit(1);
  if (!row) throw sourceError();
  return { channel: row.channel, activityAt: row.updatedAt };
}

/** Loads the team record, creating it from the source row on first staff action. */
export async function getOrCreateInboxStateInTransaction(
  tx: DatabaseTransaction,
  input: { businessId: string; source: InboxSource },
): Promise<typeof inboxConversationStates.$inferSelect> {
  const key = inboxSourceKey(input.source);
  const [existing] = await tx.select().from(inboxConversationStates)
    .where(and(eq(inboxConversationStates.businessId, input.businessId), eq(inboxConversationStates.sourceKey, key))).limit(1);
  if (existing) return existing;
  const source = await readInboxSource(tx, input.businessId, input.source);
  await tx.insert(inboxConversationStates).values({
    businessId: input.businessId,
    channel: source.channel,
    sourceKey: key,
    conversationId: input.source.kind === "conversation" ? input.source.id : null,
    callId: input.source.kind === "call" ? input.source.id : null,
    lastActivityAt: source.activityAt,
  }).onConflictDoNothing({ target: [inboxConversationStates.businessId, inboxConversationStates.sourceKey] });
  const [created] = await tx.select().from(inboxConversationStates)
    .where(and(eq(inboxConversationStates.businessId, input.businessId), eq(inboxConversationStates.sourceKey, key))).limit(1);
  if (!created) throw sourceError();
  return created;
}

/** The state without creating it, for read paths. */
export async function findInboxStateInTransaction(
  tx: DatabaseTransaction,
  input: { businessId: string; source: InboxSource },
): Promise<typeof inboxConversationStates.$inferSelect | null> {
  const [row] = await tx.select().from(inboxConversationStates)
    .where(and(eq(inboxConversationStates.businessId, input.businessId), eq(inboxConversationStates.sourceKey, inboxSourceKey(input.source)))).limit(1);
  return row ?? null;
}

const transitions: Record<InboxStatus, readonly InboxStatus[]> = {
  open: ["waiting_for_staff", "waiting_for_customer", "resolved", "archived"],
  waiting_for_staff: ["open", "resolved", "archived"],
  waiting_for_customer: ["open", "resolved", "archived"],
  resolved: ["open", "archived"],
  archived: ["open"],
};

export type UpdateInboxStateInput = {
  userId: string;
  businessId: string;
  source: InboxSource;
  /** Null unassigns; undefined leaves the assignment alone. */
  assigneeUserId?: string | null;
  status?: InboxStatus;
  unread?: "read" | "unread";
  priority?: InboxPriority | null;
};

async function assertAssignee(tx: DatabaseTransaction, businessId: string, assigneeUserId: string): Promise<void> {
  const [member] = await tx.select({ userId: businessMemberships.userId }).from(businessMemberships)
    .where(and(
      eq(businessMemberships.businessId, businessId),
      eq(businessMemberships.userId, assigneeUserId),
      eq(businessMemberships.status, "active"),
    )).limit(1);
  if (!member) throw Object.assign(new Error("That person is not an active member of this business."), { status: 400, code: "invalid_assignee" });
}

/** Applies one staff change, writes its event and audit row, and notifies the dashboard. */
export async function updateInboxConversation(
  context: DomainContext,
  input: UpdateInboxStateInput,
): Promise<typeof inboxConversationStates.$inferSelect> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId });
    requireInboxPermission(role, "inbox.view");
    if (input.assigneeUserId !== undefined && input.assigneeUserId !== null) {
      requireInboxPermission(role, "inbox.conversations.assign");
      await assertAssignee(tx, input.businessId, input.assigneeUserId);
    }
    if (input.status && input.status !== "resolved") requireInboxPermission(role, "inbox.conversations.resolve");
    if (input.status === "archived") requireInboxPermission(role, "inbox.conversations.archive");
    if (input.unread !== undefined) requireInboxPermission(role, "inbox.conversations.reply");

    const state = await getOrCreateInboxStateInTransaction(tx, { businessId: input.businessId, source: input.source });
    if (input.status && !transitions[state.status as InboxStatus].includes(input.status) && input.status !== state.status) {
      throw Object.assign(new Error("That conversation status change is not allowed."), { status: 409, code: "invalid_status_transition" });
    }

    const now = new Date();
    const next: Partial<typeof inboxConversationStates.$inferInsert> = { updatedAt: now, lastActivityAt: now };
    const changes: Record<string, unknown> = {};
    const eventKinds: string[] = [];

    if (input.assigneeUserId !== undefined && input.assigneeUserId !== state.assigneeUserId) {
      next.assigneeUserId = input.assigneeUserId;
      changes.assigneeUserId = input.assigneeUserId;
      eventKinds.push(input.assigneeUserId === null ? "unassigned" : state.assigneeUserId ? "reassigned" : "assigned");
    }
    if (input.status && input.status !== state.status) {
      next.status = input.status;
      changes.status = input.status;
      eventKinds.push("status_changed");
      if (input.status === "resolved") next.resolvedAt = now;
      if (input.status === "open") next.resolvedAt = null;
      if (input.status === "archived") next.archivedAt = now;
    }
    if (input.unread === "read" && state.unreadCount !== 0) {
      next.unreadCount = 0;
      changes.unreadCount = 0;
      eventKinds.push("marked_read");
    }
    if (input.unread === "unread" && state.unreadCount === 0) {
      next.unreadCount = 1;
      changes.unreadCount = 1;
      eventKinds.push("marked_unread");
    }
    if (input.priority !== undefined && input.priority !== state.priority) {
      next.priority = input.priority;
      changes.priority = input.priority;
    }
    if (!eventKinds.length && !Object.keys(changes).length) return state;

    const [updated] = await tx.update(inboxConversationStates).set(next)
      .where(and(eq(inboxConversationStates.id, state.id), eq(inboxConversationStates.businessId, input.businessId)))
      .returning();
    if (!updated) throw sourceError();

    for (const kind of eventKinds) {
      await tx.insert(inboxConversationEvents).values({
        businessId: input.businessId,
        stateId: state.id,
        kind,
        actorUserId: input.userId,
        metadata: { changes },
        createdAt: now,
      });
    }
    await tx.insert(auditLogs).values({
      businessId: input.businessId,
      actorUserId: input.userId,
      eventType: "inbox.conversation.updated",
      entityType: "inbox_conversation_state",
      entityId: state.id,
      payload: { sourceKey: state.sourceKey, changes },
    });
    await enqueueOutbox(tx, {
      topic: "realtime.publish",
      businessId: input.businessId,
      aggregateType: "conversation",
      aggregateId: input.source.id,
      dedupeKey: `inbox-state:${state.id}:${now.getTime()}`,
      payload: { type: "conversation.updated", entityId: input.source.id, inbox: true, actions: eventKinds },
    });
    if (input.assigneeUserId && input.assigneeUserId !== input.userId) {
      await postBusinessNotificationInTransaction(tx, {
        businessId: input.businessId,
        kind: "inbox_assignment",
        key: `inbox-assignment:${state.id}:${input.assigneeUserId}`,
        recipientUserId: input.assigneeUserId,
        href: `/inbox?${input.source.kind}=${input.source.id}`,
      });
    }
    return updated;
  });
}

export type InboxEvent = {
  id: string;
  kind: string;
  body: string | null;
  actorName: string | null;
  createdAt: string;
};

/** Staff-only timeline. Callers must never copy this into a customer transcript. */
export async function listInboxEvents(
  context: DomainContext,
  input: { userId: string; businessId: string; source: InboxSource },
): Promise<InboxEvent[]> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    await requireBusinessMembership(tx, input);
    const state = await findInboxStateInTransaction(tx, input);
    if (!state) return [];
    const rows = await tx.select({ id: inboxConversationEvents.id, kind: inboxConversationEvents.kind, body: inboxConversationEvents.body, actorName: users.name, createdAt: inboxConversationEvents.createdAt })
      .from(inboxConversationEvents)
      .leftJoin(users, eq(inboxConversationEvents.actorUserId, users.id))
      .where(and(eq(inboxConversationEvents.businessId, input.businessId), eq(inboxConversationEvents.stateId, state.id)))
      .orderBy(desc(inboxConversationEvents.createdAt)).limit(200);
    return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
  });
}

/** Adds an internal note. Notes never enter messages, transcripts or customer views. */
export async function createInboxNote(
  context: DomainContext,
  input: { userId: string; businessId: string; source: InboxSource; body: string },
): Promise<InboxEvent> {
  const body = input.body.trim().slice(0, 5000);
  if (!body) throw Object.assign(new Error("Write a note before saving it."), { status: 400, code: "note_required" });
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId });
    requireInboxPermission(role, "inbox.notes.create");
    const state = await getOrCreateInboxStateInTransaction(tx, { businessId: input.businessId, source: input.source });
    const now = new Date();
    const [event] = await tx.insert(inboxConversationEvents).values({
      businessId: input.businessId, stateId: state.id, kind: "note", actorUserId: input.userId, body, createdAt: now,
    }).returning();
    if (!event) throw Object.assign(new Error("The note could not be saved."), { status: 500, code: "note_failed" });
    await tx.update(inboxConversationStates).set({ updatedAt: now, lastActivityAt: now }).where(eq(inboxConversationStates.id, state.id));
    await tx.insert(auditLogs).values({
      businessId: input.businessId, actorUserId: input.userId, eventType: "inbox.note.created",
      entityType: "inbox_conversation_state", entityId: state.id, payload: { sourceKey: state.sourceKey, length: body.length },
    });
    await enqueueOutbox(tx, {
      topic: "realtime.publish", businessId: input.businessId, aggregateType: "conversation",
      aggregateId: input.source.id, dedupeKey: `inbox-note:${event.id}`,
      payload: { type: "conversation.updated", entityId: input.source.id, inbox: true, actions: ["note"] },
    });
    if (state.assigneeUserId && state.assigneeUserId !== input.userId) {
      await postBusinessNotificationInTransaction(tx, {
        businessId: input.businessId, kind: "inbox_note", key: `inbox-note:${state.id}:${event.id}`,
        recipientUserId: state.assigneeUserId, href: `/inbox?${input.source.kind}=${input.source.id}`,
      });
    }
    const [row] = await tx.select({ actorName: users.name }).from(users).where(eq(users.id, input.userId)).limit(1);
    return { id: event.id, kind: event.kind, body: event.body, actorName: row?.actorName ?? null, createdAt: now.toISOString() };
  });
}

export type InboxSummary = {
  total: number;
  byChannel: Record<string, number>;
  open: number;
  resolved: number;
  unassigned: number;
  unread: number;
  handovers: number;
  leads: number;
};

/** Counts for the Inbox's analytics tab, read from the source tables and team state. */
export async function getInboxSummary(
  context: DomainContext,
  input: { userId: string; businessId: string },
): Promise<InboxSummary> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, input);
    requireInboxPermission(role, "inbox.analytics.view");
    const callRows = await tx.select({ transport: calls.transport }).from(calls).where(eq(calls.businessId, input.businessId));
    const chatRows = await tx.select({ channel: conversations.channel, teamRequestedAt: conversations.teamRequestedAt, contactId: conversations.contactId }).from(conversations).where(eq(conversations.businessId, input.businessId));
    const stateRows = await tx.select({ status: inboxConversationStates.status, assigneeUserId: inboxConversationStates.assigneeUserId, unreadCount: inboxConversationStates.unreadCount }).from(inboxConversationStates).where(eq(inboxConversationStates.businessId, input.businessId));
    const byChannel: Record<string, number> = {};
    for (const call of callRows) {
      const channel = call.transport.toLowerCase().includes("web") ? "web_call" : "phone_call";
      byChannel[channel] = (byChannel[channel] ?? 0) + 1;
    }
    for (const chat of chatRows) byChannel[chat.channel] = (byChannel[chat.channel] ?? 0) + 1;
    return {
      total: callRows.length + chatRows.length,
      byChannel,
      open: stateRows.filter((state) => state.status === "open" || state.status.startsWith("waiting")).length,
      resolved: stateRows.filter((state) => state.status === "resolved").length,
      unassigned: stateRows.filter((state) => !state.assigneeUserId).length,
      unread: stateRows.reduce((count, state) => count + state.unreadCount, 0),
      handovers: chatRows.filter((chat) => chat.teamRequestedAt !== null).length,
      leads: new Set(chatRows.map((chat) => chat.contactId).filter(Boolean)).size,
    };
  });
}

/** Suggestions come from saved records only. No model call runs in this path. */
export async function getInboxAssistance(
  context: DomainContext,
  input: { userId: string; businessId: string; source: InboxSource },
): Promise<{ summary: string | null; suggestedAction: string; intent: string | null }> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    await requireBusinessMembership(tx, input);
    if (input.source.kind === "call") {
      const [row] = await tx.select({ summary: conversations.summary, intent: conversations.currentIntent }).from(calls)
        .leftJoin(conversations, eq(calls.conversationId, conversations.id))
        .where(and(eq(calls.id, input.source.id), eq(calls.businessId, input.businessId))).limit(1);
      if (!row) throw sourceError();
      return {
        summary: row.summary ?? null,
        intent: row.intent ?? null,
        suggestedAction: row.summary ? "Review the call summary and add a follow-up if the caller needs one." : "Review the call details; no saved summary is available.",
      };
    }
    const [row] = await tx.select({ summary: conversations.summary, intent: conversations.currentIntent, automationState: conversations.automationState, teamRequestedAt: conversations.teamRequestedAt }).from(conversations)
      .where(and(eq(conversations.id, input.source.id), eq(conversations.businessId, input.businessId))).limit(1);
    if (!row) throw sourceError();
    const waiting = row.teamRequestedAt !== null || row.automationState === "human_handoff";
    return {
      summary: row.summary ?? null,
      intent: row.intent ?? null,
      suggestedAction: waiting ? "A visitor asked for a person. Join the chat or write a staff reply." : "Read the thread and reply if the visitor still needs help.",
    };
  });
}

/** Customer side of a call or chat, using the existing CRM and appointment records. */
export async function getInboxCustomerContext(
  context: DomainContext,
  input: { userId: string; businessId: string; source: InboxSource },
): Promise<{
  contactId: string | null;
  contact: { id: string; name: string | null; phone: string | null; email: string | null; leadStatus: string | null } | null;
  upcomingAppointments: Array<{ id: string; startsAt: string; status: string; serviceName: string | null }>;
  pastAppointments: Array<{ id: string; startsAt: string; status: string; serviceName: string | null }>;
  callCount: number;
  conversationCount: number;
}> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, input);
    requireInboxPermission(role, "inbox.customer_context.view");
    let contactId: string | null = null;
    if (input.source.kind === "call") {
      const [row] = await tx.select({ contactId: calls.contactId }).from(calls)
        .where(and(eq(calls.id, input.source.id), eq(calls.businessId, input.businessId))).limit(1);
      if (!row) throw sourceError();
      contactId = row.contactId;
    } else {
      const [row] = await tx.select({ contactId: conversations.contactId }).from(conversations)
        .where(and(eq(conversations.id, input.source.id), eq(conversations.businessId, input.businessId))).limit(1);
      if (!row) throw sourceError();
      contactId = row.contactId;
    }
    if (!contactId) return { contactId: null, contact: null, upcomingAppointments: [], pastAppointments: [], callCount: 0, conversationCount: 0 };

    const [contact] = await tx.select({ id: contacts.id, name: contacts.name, phone: contacts.phone, email: contacts.email, leadStatus: contacts.leadStatus }).from(contacts)
      .where(and(eq(contacts.id, contactId), eq(contacts.businessId, input.businessId))).limit(1);
    const now = new Date();
    const appointmentShape = {
      id: appointments.id, startsAt: appointments.startsAt, status: appointments.status, serviceName: services.name,
    };
    const upcomingAppointments = await tx.select(appointmentShape).from(appointments)
      .leftJoin(services, eq(appointments.serviceId, services.id))
      .where(and(eq(appointments.businessId, input.businessId), eq(appointments.contactId, contactId), gte(appointments.startsAt, now)))
      .orderBy(appointments.startsAt).limit(5);
    const pastAppointments = await tx.select(appointmentShape).from(appointments)
      .leftJoin(services, eq(appointments.serviceId, services.id))
      .where(and(eq(appointments.businessId, input.businessId), eq(appointments.contactId, contactId), lt(appointments.startsAt, now)))
      .orderBy(desc(appointments.startsAt)).limit(5);
    const callCount = (await tx.select({ id: calls.id }).from(calls)
      .where(and(eq(calls.businessId, input.businessId), eq(calls.contactId, contactId)))).length;
    const conversationCount = (await tx.select({ id: conversations.id }).from(conversations)
      .where(and(eq(conversations.businessId, input.businessId), eq(conversations.contactId, contactId)))).length;
    return {
      contactId,
      contact: contact ?? null,
      upcomingAppointments: upcomingAppointments.map((row) => ({ ...row, startsAt: row.startsAt.toISOString() })),
      pastAppointments: pastAppointments.map((row) => ({ ...row, startsAt: row.startsAt.toISOString() })),
      callCount,
      conversationCount,
    };
  });
}
