import { and, desc, eq, gte, inArray, isNull, lt, or, sql } from "drizzle-orm";

import {
  auditLogs,
  businessMemberships,
  businesses,
  callRecoveryAttempts,
  callRecoveryOpportunities,
  callRecoveryRules,
  callRecoveryTemplates,
  calls,
  contacts,
  enqueueOutbox,
  users,
  withBusinessTransaction,
  type DatabaseTransaction,
} from "@Callivio/db";
import type { AuthzRole } from "@Callivio/contracts";

import { AuthorizationError, hasMinimumRole, requireBusinessMembership } from "../authz";
import type { DomainContext } from "./context";

// Missed Call Recovery. A missed call is a call the business did not handle,
// which is not the same as a call that disconnected. Classification reads the
// provider's own status and disposition first, and only then the AI summary.

export const RECOVERY_PERMISSIONS = [
  "call_recovery.view",
  "call_recovery.manage",
  "call_recovery.rules.manage",
  "call_recovery.callbacks.assign",
  "call_recovery.callbacks.manage",
  "call_recovery.outbound_call.manage",
  "call_recovery.messages.send",
  "call_recovery.analytics.view",
] as const;
export type RecoveryPermission = (typeof RECOVERY_PERMISSIONS)[number];

const permissionMinimumRole: Record<RecoveryPermission, AuthzRole> = {
  "call_recovery.view": "viewer",
  "call_recovery.manage": "scheduler",
  "call_recovery.rules.manage": "business_admin",
  "call_recovery.callbacks.assign": "scheduler",
  "call_recovery.callbacks.manage": "scheduler",
  // Outbound AI calling is not implemented, so this permission grants nothing yet.
  "call_recovery.outbound_call.manage": "business_admin",
  "call_recovery.messages.send": "scheduler",
  "call_recovery.analytics.view": "business_admin",
};

export function requireRecoveryPermission(role: AuthzRole, action: RecoveryPermission): void {
  if (!hasMinimumRole(role, permissionMinimumRole[action])) throw new AuthorizationError();
}

export const RECOVERY_CATEGORIES = [
  "no_answer",
  "busy",
  "abandoned",
  "disconnected_before_response",
  "ai_failed",
  "provider_failure",
  "transfer_failed",
  "callback_requested",
  "unknown",
] as const;
export type RecoveryCategory = (typeof RECOVERY_CATEGORIES)[number];

export const RECOVERY_STATUSES = [
  "new",
  "needs_review",
  "callback_requested",
  "scheduled",
  "in_progress",
  "recovered",
  "unreachable",
  "not_interested",
  "do_not_contact",
  "closed",
] as const;
export type RecoveryStatus = (typeof RECOVERY_STATUSES)[number];

export const RECOVERY_PRIORITIES = ["low", "normal", "high"] as const;
export type RecoveryPriority = (typeof RECOVERY_PRIORITIES)[number];

export const RECOVERY_TEMPLATE_KINDS = [
  "missed_call",
  "callback_confirmation",
  "callback_reminder",
  "appointment_inquiry",
  "unsuccessful_callback",
  "human_assistance",
] as const;
export type RecoveryTemplateKind = (typeof RECOVERY_TEMPLATE_KINDS)[number];

export type RecoveryRule = typeof callRecoveryRules.$inferSelect;
export type RecoveryOpportunity = typeof callRecoveryOpportunities.$inferSelect;

/**
 * Classifies a finished call from what the provider recorded. A call the agent
 * completed is never missed, however it ended. `confidence` stays null when the
 * provider's own status answers the question, since nothing was inferred.
 */
export function classifyMissedCall(input: {
  status: string;
  disposition: string | null;
  transferState: string | null;
  providerDurationSeconds: number | null;
  summaryKind: string | null;
}): { category: RecoveryCategory; source: "provider" | "ai"; confidence: number | null } | null {
  const disposition = (input.disposition ?? "").toLowerCase();
  const status = input.status.toLowerCase();

  // A call the agent handled is not a recovery opportunity.
  if (status === "completed" || status === "transferred") {
    if (input.transferState === "failed") return { category: "transfer_failed", source: "provider", confidence: null };
    return null;
  }
  if (input.summaryKind === "booked" || input.summaryKind === "message_taking") return null;

  if (disposition.includes("spam") || disposition.includes("abuse") || disposition.includes("blocked")) return null;
  if (disposition.includes("no_answer") || disposition.includes("miss") || disposition.includes("voicemail")) {
    return { category: "no_answer", source: "provider", confidence: null };
  }
  if (disposition.includes("busy")) return { category: "busy", source: "provider", confidence: null };
  if (disposition.includes("abandon") || disposition.includes("hung_up")) return { category: "abandoned", source: "provider", confidence: null };
  if (disposition.includes("connection_lost") || disposition.includes("session_expired") || disposition.includes("service_restart")) {
    return { category: "provider_failure", source: "provider", confidence: null };
  }
  if (disposition.includes("setup_failed") || disposition.includes("content_blocked")) {
    return { category: "ai_failed", source: "provider", confidence: null };
  }
  // The caller hung up before the agent said anything: the provider saw no media.
  if (input.providerDurationSeconds === null || input.providerDurationSeconds === 0) {
    return { category: "disconnected_before_response", source: "provider", confidence: null };
  }
  return { category: "unknown", source: "ai", confidence: 40 };
}

const CLOSED_STATUSES: readonly RecoveryStatus[] = ["recovered", "unreachable", "not_interested", "do_not_contact", "closed"];

function opportunityError(): Error {
  return Object.assign(new Error("Recovery opportunity not found in this business."), { status: 404, code: "recovery_opportunity_not_found" });
}

async function readOpportunity(tx: DatabaseTransaction, businessId: string, id: string): Promise<RecoveryOpportunity> {
  const [row] = await tx.select().from(callRecoveryOpportunities)
    .where(and(eq(callRecoveryOpportunities.id, id), eq(callRecoveryOpportunities.businessId, businessId))).limit(1);
  if (!row) throw opportunityError();
  return row;
}

/** The business's rules, or safe defaults when it has never configured them. */
export async function getRecoveryRulesInTransaction(tx: DatabaseTransaction, businessId: string): Promise<RecoveryRule> {
  const [existing] = await tx.select().from(callRecoveryRules).where(eq(callRecoveryRules.businessId, businessId)).limit(1);
  if (existing) return existing;
  const [created] = await tx.insert(callRecoveryRules).values({ businessId, enabled: false }).returning();
  if (!created) throw Object.assign(new Error("Could not create recovery rules."), { status: 500, code: "recovery_rules_create_failed" });
  return created;
}

/**
 * Records a recovery opportunity for a call the business did not handle.
 * Idempotent per call: a second run updates the classification instead of
 * creating a duplicate. Returns null when the call is not a missed call.
 */
export async function recordMissedCallOpportunity(
  context: DomainContext,
  input: { userId: string; businessId: string; callId: string },
): Promise<{ id: string; created: boolean } | null> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: input.userId === "system" ? "worker" : "operator" }, async (tx) => {
    if (input.userId !== "system") {
      const { role } = await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId });
      requireRecoveryPermission(role, "call_recovery.manage");
    }
    const [call] = await tx.select({
      id: calls.id, status: calls.status, disposition: calls.disposition, transferState: calls.transferState,
      providerDurationSeconds: calls.providerDurationSeconds, contactId: calls.contactId, startedAt: calls.startedAt,
      phone: contacts.phone, smsConsentStatus: contacts.smsConsentStatus, email: contacts.email,
      summaryKind: sql<string | null>`(select ${sql.identifier("summary_kind")} from conversation_sessions where call_id = ${calls.id} limit 1)`,
    }).from(calls)
      .leftJoin(contacts, eq(calls.contactId, contacts.id))
      .where(and(eq(calls.id, input.callId), eq(calls.businessId, input.businessId))).limit(1);
    if (!call) throw Object.assign(new Error("Call not found in this business."), { status: 404, code: "call_not_found" });
    if (call.startedAt > new Date()) return null;

    const classification = classifyMissedCall({
      status: call.status, disposition: call.disposition, transferState: call.transferState,
      providerDurationSeconds: call.providerDurationSeconds, summaryKind: call.summaryKind ?? null,
    });
    if (!classification) return null;

    const [existing] = await tx.select().from(callRecoveryOpportunities)
      .where(and(eq(callRecoveryOpportunities.businessId, input.businessId), eq(callRecoveryOpportunities.callId, input.callId))).limit(1);
    if (existing) {
      if (existing.category !== classification.category || existing.source !== classification.source) {
        await tx.update(callRecoveryOpportunities).set({
          category: classification.category, source: classification.source,
          confidence: classification.confidence, updatedAt: new Date(),
        }).where(eq(callRecoveryOpportunities.id, existing.id));
      }
      return { id: existing.id, created: false };
    }

    const rules = await getRecoveryRulesInTransaction(tx, input.businessId);
    const qualifies = (rules.qualifyDispositions as string[]).some((value) => (call.disposition ?? "").toLowerCase().includes(value.toLowerCase()));
    const [created] = await tx.insert(callRecoveryOpportunities).values({
      businessId: input.businessId,
      callId: input.callId,
      contactId: call.contactId ?? null,
      callerPhone: call.phone ?? null,
      category: classification.category,
      source: classification.source,
      confidence: classification.confidence,
      status: rules.enabled && qualifies ? "new" : "needs_review",
      priority: classification.category === "callback_requested" ? "high" : "normal",
      priorityReason: priorityReason(classification.category, call.phone ?? null, call.smsConsentStatus ?? null),
      detectedAt: new Date(),
      nextActionAt: rules.enabled && qualifies ? nextActionAt(new Date(), rules.waitMinutes) : null,
      metadata: { disposition: call.disposition, smsConsentStatus: call.smsConsentStatus, hasEmail: Boolean(call.email) },
    }).returning();
    if (!created) throw Object.assign(new Error("Could not create recovery opportunity."), { status: 500, code: "recovery_create_failed" });

    await tx.insert(auditLogs).values({
      businessId: input.businessId,
      actorUserId: input.userId === "system" ? null : input.userId,
      eventType: "call_recovery.opportunity.created",
      entityType: "call_recovery_opportunity",
      entityId: created.id,
      payload: { callId: input.callId, category: classification.category, source: classification.source, status: created.status },
    });
    await enqueueOutbox(tx, {
      topic: "realtime.publish",
      businessId: input.businessId,
      aggregateType: "call_recovery",
      aggregateId: created.id,
      dedupeKey: `call-recovery:${created.id}:created`,
      payload: { type: "conversation.updated", entityId: input.callId, callRecovery: true, category: classification.category },
    });
    if (rules.enabled && qualifies && rules.notifyStaff) {
      await enqueueOutbox(tx, {
        topic: "callRecovery.followUp",
        businessId: input.businessId,
        aggregateType: "call_recovery",
        aggregateId: created.id,
        dedupeKey: `call-recovery:${created.id}:followup`,
        payload: { opportunityId: created.id },
      });
    }
    return { id: created.id, created: true };
  });
}

function priorityReason(category: RecoveryCategory, phone: string | null, smsConsent: string | null): string {
  if (category === "callback_requested") return "The caller asked for a callback.";
  if (!phone) return "No phone number was captured, so no automated follow-up can run.";
  if (smsConsent && smsConsent !== "granted") return "The contact has not agreed to texts, so only a staff call can follow up.";
  return "The business did not handle this call.";
}

/** The first moment a follow-up may run, inside the rule's retry window. Hours are UTC. */
export function nextActionAt(from: Date, waitMinutes: number, startHour = 9, endHour = 17): Date {
  const due = new Date(from.getTime() + waitMinutes * 60_000);
  const hour = due.getUTCHours();
  if (hour >= startHour && hour < endHour) return due;
  const next = new Date(due);
  if (hour >= endHour) next.setUTCDate(next.getUTCDate() + 1);
  next.setUTCHours(startHour, 0, 0, 0);
  return next;
}

export type RecoveryInput = {
  userId: string;
  businessId: string;
  status?: RecoveryStatus;
  assigneeUserId?: string | null;
  priority?: RecoveryPriority;
  note?: string | null;
  nextActionAt?: Date | null;
};

/** A manual staff action on an opportunity. Every change is audited. */
export async function updateRecoveryOpportunity(context: DomainContext, input: RecoveryInput & { id: string }): Promise<RecoveryOpportunity> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId });
    requireRecoveryPermission(role, "call_recovery.callbacks.manage");
    const current = await readOpportunity(tx, input.businessId, input.id);

    if (input.assigneeUserId !== undefined && input.assigneeUserId !== null) {
      const [member] = await tx.select({ userId: businessMemberships.userId }).from(businessMemberships)
        .where(and(eq(businessMemberships.businessId, input.businessId), eq(businessMemberships.userId, input.assigneeUserId), eq(businessMemberships.status, "active"))).limit(1);
      if (!member) throw Object.assign(new Error("That person is not an active member of this business."), { status: 400, code: "invalid_assignee" });
    }

    const now = new Date();
    const updates: Partial<typeof callRecoveryOpportunities.$inferInsert> = { updatedAt: now };
    if (input.status && input.status !== current.status) {
      updates.status = input.status;
      if (CLOSED_STATUSES.includes(input.status)) updates.closedAt = now;
      if (input.status === "scheduled" || input.status === "in_progress" || input.status === "new") updates.closedAt = null;
    }
    if (input.assigneeUserId !== undefined) updates.assigneeUserId = input.assigneeUserId;
    if (input.priority && input.priority !== current.priority) updates.priority = input.priority;
    if (input.nextActionAt !== undefined) updates.nextActionAt = input.nextActionAt;

    const [updated] = await tx.update(callRecoveryOpportunities).set(updates)
      .where(and(eq(callRecoveryOpportunities.id, current.id), eq(callRecoveryOpportunities.businessId, input.businessId))).returning();
    if (!updated) throw opportunityError();

    if (input.note) {
      await tx.insert(callRecoveryAttempts).values({
        businessId: input.businessId, opportunityId: current.id, channel: "note", outcome: "scheduled",
        actorUserId: input.userId, source: "human", body: input.note.slice(0, 5000),
      });
    }
    await tx.insert(auditLogs).values({
      businessId: input.businessId, actorUserId: input.userId,
      eventType: "call_recovery.opportunity.updated", entityType: "call_recovery_opportunity", entityId: current.id,
      payload: {
        callId: current.callId,
        ...(input.status ? { status: input.status } : {}),
        ...(input.assigneeUserId !== undefined ? { assigneeUserId: input.assigneeUserId } : {}),
        ...(input.priority ? { priority: input.priority } : {}),
        ...(input.note ? { hasNote: true } : {}),
      },
    });
    return updated;
  });
}

export type RecoveryListInput = {
  userId: string;
  businessId: string;
  status?: RecoveryStatus;
  category?: RecoveryCategory;
  assigneeId?: string;
  search?: string;
  from?: Date;
  to?: Date;
  limit?: number;
  cursor?: string;
};

export type RecoveryListItem = {
  id: string;
  callId: string;
  contactId: string | null;
  contactName: string | null;
  callerPhone: string | null;
  category: RecoveryCategory;
  source: string;
  status: RecoveryStatus;
  priority: RecoveryPriority;
  priorityReason: string | null;
  assigneeUserId: string | null;
  assigneeName: string | null;
  attempts: number;
  detectedAt: string;
  nextActionAt: string | null;
  lastAttemptAt: string | null;
};

/** One page of opportunities, newest first. Search and filters run in SQL. */
export async function listRecoveryOpportunities(context: DomainContext, input: RecoveryListInput): Promise<{ items: RecoveryListItem[]; nextCursor: string | null }> {
  const limit = Math.min(Math.max(Math.trunc(input.limit ?? 50), 1), 100);
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId });
    requireRecoveryPermission(role, "call_recovery.view");
    const conditions = [eq(callRecoveryOpportunities.businessId, input.businessId)];
    if (input.status) conditions.push(eq(callRecoveryOpportunities.status, input.status));
    if (input.category) conditions.push(eq(callRecoveryOpportunities.category, input.category));
    if (input.assigneeId) conditions.push(eq(callRecoveryOpportunities.assigneeUserId, input.assigneeId));
    if (input.from) conditions.push(gte(callRecoveryOpportunities.detectedAt, input.from));
    if (input.to) conditions.push(lt(callRecoveryOpportunities.detectedAt, input.to));
    if (input.search) {
      const pattern = `%${input.search}%`;
      conditions.push(ilikeSafe(contacts.name, pattern));
      conditions.push(ilikeSafe(contacts.phone, pattern));
      conditions.push(ilikeSafe(callRecoveryOpportunities.callerPhone, pattern));
    }
    if (input.cursor) conditions.push(lt(callRecoveryOpportunities.detectedAt, new Date(input.cursor)));

    const rows = await tx.select({
      id: callRecoveryOpportunities.id,
      callId: callRecoveryOpportunities.callId,
      contactId: callRecoveryOpportunities.contactId,
      contactName: contacts.name,
      callerPhone: callRecoveryOpportunities.callerPhone,
      category: callRecoveryOpportunities.category,
      source: callRecoveryOpportunities.source,
      status: callRecoveryOpportunities.status,
      priority: callRecoveryOpportunities.priority,
      priorityReason: callRecoveryOpportunities.priorityReason,
      assigneeUserId: callRecoveryOpportunities.assigneeUserId,
      assigneeName: users.name,
      attempts: callRecoveryOpportunities.attempts,
      detectedAt: callRecoveryOpportunities.detectedAt,
      nextActionAt: callRecoveryOpportunities.nextActionAt,
      lastAttemptAt: callRecoveryOpportunities.lastAttemptAt,
    }).from(callRecoveryOpportunities)
      .leftJoin(contacts, eq(callRecoveryOpportunities.contactId, contacts.id))
      .leftJoin(users, eq(callRecoveryOpportunities.assigneeUserId, users.id))
      .where(and(...conditions.filter(Boolean)))
      .orderBy(desc(callRecoveryOpportunities.detectedAt))
      .limit(limit + 1);

    const page = rows.slice(0, limit);
    return {
      items: page.map((row) => ({
        ...row,
        category: row.category as RecoveryCategory,
        status: row.status as RecoveryStatus,
        priority: row.priority as RecoveryPriority,
        detectedAt: row.detectedAt.toISOString(),
        nextActionAt: row.nextActionAt?.toISOString() ?? null,
        lastAttemptAt: row.lastAttemptAt?.toISOString() ?? null,
      })),
      nextCursor: rows.length > limit && page.at(-1) ? page.at(-1)!.detectedAt.toISOString() : null,
    };
  });
}

function ilikeSafe(column: Parameters<typeof sql>[0] extends never ? never : any, pattern: string) {
  return sql`${column}::text ilike ${pattern}`;
}

export type RecoveryRulesInput = {
  enabled?: boolean;
  qualifyDispositions?: string[];
  followUpChannel?: "none" | "sms" | "email";
  waitMinutes?: number;
  maxAttempts?: number;
  retryWindowStartHour?: number;
  retryWindowEndHour?: number;
  notifyStaff?: boolean;
  templateId?: string | null;
};

/** Saves the business's recovery rules. Disabled by default until an owner turns them on. */
export async function saveRecoveryRules(
  context: DomainContext,
  input: RecoveryRulesInput & { userId: string; businessId: string },
): Promise<RecoveryRule> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId });
    requireRecoveryPermission(role, "call_recovery.rules.manage");
    if (input.retryWindowStartHour !== undefined && input.retryWindowEndHour !== undefined && input.retryWindowStartHour >= input.retryWindowEndHour) {
      throw Object.assign(new Error("The retry window must start before it ends."), { status: 400, code: "invalid_retry_window" });
    }
    if (input.followUpChannel === "sms" || input.followUpChannel === "email") {
      const [business] = await tx.select({ timezone: businesses.timezone }).from(businesses).where(eq(businesses.id, input.businessId)).limit(1);
      if (!business) throw Object.assign(new Error("Business not found."), { status: 404, code: "business_not_found" });
    }
    const current = await getRecoveryRulesInTransaction(tx, input.businessId);
    const [updated] = await tx.update(callRecoveryRules).set({
      ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
      ...(input.qualifyDispositions ? { qualifyDispositions: input.qualifyDispositions } : {}),
      ...(input.followUpChannel ? { followUpChannel: input.followUpChannel } : {}),
      ...(input.waitMinutes !== undefined ? { waitMinutes: input.waitMinutes } : {}),
      ...(input.maxAttempts !== undefined ? { maxAttempts: input.maxAttempts } : {}),
      ...(input.retryWindowStartHour !== undefined ? { retryWindowStartHour: input.retryWindowStartHour } : {}),
      ...(input.retryWindowEndHour !== undefined ? { retryWindowEndHour: input.retryWindowEndHour } : {}),
      ...(input.notifyStaff !== undefined ? { notifyStaff: input.notifyStaff } : {}),
      ...(input.templateId !== undefined ? { templateId: input.templateId } : {}),
      updatedAt: new Date(),
    }).where(and(eq(callRecoveryRules.id, current.id), eq(callRecoveryRules.businessId, input.businessId))).returning();
    if (!updated) throw Object.assign(new Error("Could not save recovery rules."), { status: 500, code: "recovery_rules_save_failed" });
    await tx.insert(auditLogs).values({
      businessId: input.businessId, actorUserId: input.userId,
      eventType: "call_recovery.rules.updated", entityType: "call_recovery_rules", entityId: current.id,
      payload: { ...input, previousEnabled: current.enabled },
    });
    return updated;
  });
}

/** Saves a new template version. The previous version stays readable. */
export async function saveRecoveryTemplate(
  context: DomainContext,
  input: { userId: string; businessId: string; kind: RecoveryTemplateKind; channel: "sms" | "email"; body: string },
): Promise<{ id: string; version: number }> {
  const body = input.body.trim();
  if (!body) throw Object.assign(new Error("Write the message before saving it."), { status: 400, code: "template_body_required" });
  if (body.length > 1600) throw Object.assign(new Error("The message is too long."), { status: 400, code: "template_too_long" });
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId });
    requireRecoveryPermission(role, "call_recovery.rules.manage");
    const [latest] = await tx.select({ version: callRecoveryTemplates.version }).from(callRecoveryTemplates)
      .where(and(eq(callRecoveryTemplates.businessId, input.businessId), eq(callRecoveryTemplates.kind, input.kind), eq(callRecoveryTemplates.channel, input.channel)))
      .orderBy(desc(callRecoveryTemplates.version)).limit(1);
    const version = (latest?.version ?? 0) + 1;
    const [created] = await tx.insert(callRecoveryTemplates).values({
      businessId: input.businessId, kind: input.kind, channel: input.channel, body, version,
    }).returning({ id: callRecoveryTemplates.id, version: callRecoveryTemplates.version });
    if (!created) throw Object.assign(new Error("Could not save the template."), { status: 500, code: "template_save_failed" });
    await tx.insert(auditLogs).values({
      businessId: input.businessId, actorUserId: input.userId,
      eventType: "call_recovery.template.saved", entityType: "call_recovery_template", entityId: created.id,
      payload: { kind: input.kind, channel: input.channel, version },
    });
    return created;
  });
}

/** Lists templates for the business, newest version per kind and channel. */
export async function listRecoveryTemplates(context: DomainContext, input: { userId: string; businessId: string }): Promise<Array<{ id: string; kind: string; channel: string; body: string; version: number; createdAt: string }>> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    await requireBusinessMembership(tx, input);
    const rows = await tx.select().from(callRecoveryTemplates)
      .where(eq(callRecoveryTemplates.businessId, input.businessId))
      .orderBy(desc(callRecoveryTemplates.createdAt)).limit(200);
    return rows.map((row) => ({ id: row.id, kind: row.kind, channel: row.channel, body: row.body, version: row.version, createdAt: row.createdAt.toISOString() }));
  });
}

/**
 * Records a follow-up attempt and, for SMS, queues the existing sms.send job.
 * Consent decides whether anything is queued: an opt-out or a missing number
 * records an unreachable attempt instead of sending.
 */
export async function recordRecoveryAttempt(
  context: DomainContext,
  input: { userId: string; businessId: string; opportunityId: string; channel: "sms" | "email" | "staff_call"; body?: string | null },
): Promise<{ id: string; outcome: "sent" | "unreachable" | "failed" }> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: input.userId === "system" ? "worker" : "operator" }, async (tx) => {
    if (input.userId === "system") {
      // Worker context: the job already proved the business owns the row.
    } else {
      const { role } = await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId });
      requireRecoveryPermission(role, "call_recovery.messages.send");
    }
    const opportunity = await readOpportunity(tx, input.businessId, input.opportunityId);
    if (CLOSED_STATUSES.includes(opportunity.status as RecoveryStatus)) {
      throw Object.assign(new Error("This opportunity is closed."), { status: 409, code: "opportunity_closed" });
    }
    const rules = await getRecoveryRulesInTransaction(tx, input.businessId);
    if (opportunity.attempts >= rules.maxAttempts) {
      throw Object.assign(new Error("The follow-up attempt limit is reached."), { status: 409, code: "attempt_limit_reached" });
    }
    const [contact] = opportunity.contactId
      ? await tx.select({ phone: contacts.phone, email: contacts.email, smsConsentStatus: contacts.smsConsentStatus, blockedAt: contacts.operatorBlockedAt })
        .from(contacts).where(and(eq(contacts.id, opportunity.contactId), eq(contacts.businessId, input.businessId))).limit(1)
      : [];

    const now = new Date();
    const consentBlocked = input.channel === "sms" && (contact?.blockedAt || (contact?.smsConsentStatus ?? "unknown") !== "granted");
    const missingTarget = input.channel === "sms" ? !(contact?.phone ?? opportunity.callerPhone) : input.channel === "email" ? !contact?.email : false;

    if (consentBlocked || missingTarget) {
      const [attempt] = await tx.insert(callRecoveryAttempts).values({
        businessId: input.businessId, opportunityId: opportunity.id, channel: input.channel,
        outcome: "unreachable", actorUserId: input.userId === "system" ? null : input.userId, source: input.userId === "system" ? "system" : "human",
        body: input.body ?? null, error: consentBlocked ? "consent_required" : "no_contact_detail",
      }).returning({ id: callRecoveryAttempts.id });
      await tx.update(callRecoveryOpportunities).set({
        attempts: sql`${callRecoveryOpportunities.attempts} + 1`, lastAttemptAt: now,
        status: "unreachable", updatedAt: now,
      }).where(eq(callRecoveryOpportunities.id, opportunity.id));
      if (!attempt) throw Object.assign(new Error("Could not record the attempt."), { status: 500, code: "attempt_create_failed" });
      return { id: attempt.id, outcome: "unreachable" };
    }

    const body = (input.body ?? "").trim();
    const [attempt] = await tx.insert(callRecoveryAttempts).values({
      businessId: input.businessId, opportunityId: opportunity.id, channel: input.channel,
      outcome: input.channel === "staff_call" ? "scheduled" : "sent",
      actorUserId: input.userId === "system" ? null : input.userId, source: input.userId === "system" ? "system" : "human",
      body: body || null,
    }).returning({ id: callRecoveryAttempts.id });
    if (!attempt) throw Object.assign(new Error("Could not record the attempt."), { status: 500, code: "attempt_create_failed" });
    if (input.channel === "sms") {
      await enqueueOutbox(tx, {
        topic: "sms.send", businessId: input.businessId, aggregateType: "call_recovery_attempt",
        aggregateId: attempt.id, dedupeKey: `recovery-sms:${attempt.id}`,
        payload: { attemptId: attempt.id, to: contact?.phone ?? opportunity.callerPhone, body },
      });
    }
    await tx.update(callRecoveryOpportunities).set({
      attempts: sql`${callRecoveryOpportunities.attempts} + 1`, lastAttemptAt: now,
      status: "in_progress", nextActionAt: null, updatedAt: now,
    }).where(eq(callRecoveryOpportunities.id, opportunity.id));
    return { id: attempt.id, outcome: "sent" };
  });
}

export type RecoverySummary = {
  missedCalls: number;
  opportunities: number;
  awaitingCallback: number;
  scheduled: number;
  completedCallbacks: number;
  recovered: number;
  unreachable: number;
  appointmentsRecovered: number;
  byCategory: Record<string, number>;
  byChannel: Record<string, number>;
};

/** Recovery metrics. A scheduled callback, a completed one and a recovered lead stay distinct. */
export async function getRecoverySummary(
  context: DomainContext,
  input: { userId: string; businessId: string; from: Date; to: Date },
): Promise<RecoverySummary> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, input);
    requireRecoveryPermission(role, "call_recovery.analytics.view");
    const rows = await tx.select({
      status: callRecoveryOpportunities.status, category: callRecoveryOpportunities.category,
      attempts: callRecoveryOpportunities.attempts, recoveredAppointmentId: callRecoveryOpportunities.recoveredAppointmentId,
    }).from(callRecoveryOpportunities).where(and(
      eq(callRecoveryOpportunities.businessId, input.businessId),
      gte(callRecoveryOpportunities.detectedAt, input.from),
      lt(callRecoveryOpportunities.detectedAt, input.to),
    ));
    const attemptRows = await tx.select({ channel: callRecoveryAttempts.channel, outcome: callRecoveryAttempts.outcome })
      .from(callRecoveryAttempts).where(and(
        eq(callRecoveryAttempts.businessId, input.businessId),
        gte(callRecoveryAttempts.createdAt, input.from),
        lt(callRecoveryAttempts.createdAt, input.to),
      ));
    const byCategory: Record<string, number> = {};
    const byChannel: Record<string, number> = {};
    let awaitingCallback = 0, scheduled = 0, completedCallbacks = 0, recovered = 0, unreachable = 0, appointmentsRecovered = 0;
    for (const row of rows) {
      byCategory[row.category] = (byCategory[row.category] ?? 0) + 1;
      if (row.status === "callback_requested" || row.status === "new" || row.status === "needs_review") awaitingCallback += 1;
      if (row.status === "scheduled") scheduled += 1;
      if (row.status === "recovered") recovered += 1;
      if (row.status === "unreachable") unreachable += 1;
      if (row.recoveredAppointmentId) appointmentsRecovered += 1;
      if (row.attempts > 0 && (row.status === "recovered" || row.status === "not_interested")) completedCallbacks += 1;
    }
    for (const attempt of attemptRows) {
      if (attempt.outcome === "delivered" || attempt.outcome === "reached") byChannel[attempt.channel] = (byChannel[attempt.channel] ?? 0) + 1;
    }
    return {
      missedCalls: rows.length,
      opportunities: rows.length,
      awaitingCallback,
      scheduled,
      completedCallbacks,
      recovered,
      unreachable,
      appointmentsRecovered,
      byCategory,
      byChannel,
    };
  });
}