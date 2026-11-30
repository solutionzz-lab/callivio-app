import { and, count, desc, eq, gte, inArray, isNull, lt, or, sql, type SQL } from "drizzle-orm";

import {
  auditLogs,
  calls,
  callEvaluationDimensions,
  callEvaluations,
  improvementRecommendations,
  knowledgeGaps,
  sentimentIntentAnalyses,
  withBusinessTransaction,
  type DatabaseTransaction,
} from "@Callivio/db";

import { AuthorizationError, hasMinimumRole, requireBusinessMembership } from "../authz";
import { recordAuditEvent } from "./audit";
import type { AuthzRole } from "@Callivio/contracts";
import type { DomainContext } from "./context";

export const VOICE_INTELLIGENCE_EVALUATION_VERSION = "voice-intelligence-v1";

export const VOICE_INTELLIGENCE_PERMISSIONS = [
  "voice_intelligence.view",
  "voice_intelligence.calls.view",
  "voice_intelligence.evaluations.view",
  "voice_intelligence.evaluations.review",
  "voice_intelligence.classifications.manage",
  "voice_intelligence.knowledge_gaps.view",
  "voice_intelligence.recommendations.manage",
  "voice_intelligence.reports.export",
] as const;
export type VoiceIntelligencePermission = (typeof VOICE_INTELLIGENCE_PERMISSIONS)[number];

const permissionMinimumRole: Record<VoiceIntelligencePermission, AuthzRole> = {
  "voice_intelligence.view": "viewer",
  "voice_intelligence.calls.view": "viewer",
  "voice_intelligence.evaluations.view": "viewer",
  "voice_intelligence.evaluations.review": "scheduler",
  "voice_intelligence.classifications.manage": "business_admin",
  "voice_intelligence.knowledge_gaps.view": "viewer",
  "voice_intelligence.recommendations.manage": "business_admin",
  "voice_intelligence.reports.export": "business_admin",
};

export function requireVoiceIntelligencePermission(role: AuthzRole, action: VoiceIntelligencePermission): void {
  if (!hasMinimumRole(role, permissionMinimumRole[action])) throw new AuthorizationError();
}

export const EVALUATION_STATUSES = ["pending", "completed", "failed", "skipped"] as const;
export type EvaluationStatus = (typeof EVALUATION_STATUSES)[number];

export const EVALUATION_DIMENSIONS = [
  "greeting_quality",
  "understanding",
  "knowledge_accuracy",
  "booking_quality",
  "conversation_handling",
  "closing_quality",
] as const;
export type EvaluationDimension = (typeof EVALUATION_DIMENSIONS)[number];

export const SENTIMENT_LABELS = ["positive", "neutral", "negative", "mixed", "unclear"] as const;
export type SentimentLabel = (typeof SENTIMENT_LABELS)[number];

export const INTENT_LABELS = [
  "appointment_booking",
  "appointment_change",
  "service_information",
  "pricing",
  "location_hours",
  "complaint",
  "general_inquiry",
  "human_assistance",
  "spam",
  "unclear",
] as const;
export type IntentLabel = (typeof INTENT_LABELS)[number];

export const REVIEW_STATUSES = ["pending", "reviewed", "needs_improvement", "escalated", "not_applicable"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const KNOWLEDGE_GAP_REVIEW_STATUSES = ["pending", "reviewed", "addressed", "dismissed"] as const;
export type KnowledgeGapReviewStatus = (typeof KNOWLEDGE_GAP_REVIEW_STATUSES)[number];

export const RECOMMENDATION_CATEGORIES = [
  "knowledge_base",
  "greeting",
  "booking_flow",
  "transfer_destination",
  "telephony",
  "handling_instruction",
  "other",
] as const;
export type RecommendationCategory = (typeof RECOMMENDATION_CATEGORIES)[number];

export const RECOMMENDATION_STATUSES = ["open", "dismissed", "addressed"] as const;
export type RecommendationStatus = (typeof RECOMMENDATION_STATUSES)[number];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

function callError(): Error {
  return Object.assign(new Error("Call not found in this business."), { status: 404, code: "voice_intelligence_call_not_found" });
}

async function readCallInTransaction(tx: DatabaseTransaction, businessId: string, callId: string): Promise<typeof calls.$inferSelect> {
  const [row] = await tx.select().from(calls).where(and(eq(calls.id, callId), eq(calls.businessId, businessId))).limit(1);
  if (!row) throw callError();
  return row;
}

/** Gets or creates an evaluation for a call, idempotently. */
export async function getOrCreateCallEvaluationInTransaction(
  tx: DatabaseTransaction,
  input: { businessId: string; callId: string; source?: "ai" | "human" },
): Promise<typeof callEvaluations.$inferSelect> {
  const [existing] = await tx.select().from(callEvaluations)
    .where(and(eq(callEvaluations.businessId, input.businessId), eq(callEvaluations.callId, input.callId), eq(callEvaluations.evaluationVersion, VOICE_INTELLIGENCE_EVALUATION_VERSION))).limit(1);
  if (existing) return existing;
  await readCallInTransaction(tx, input.businessId, input.callId);
  const [created] = await tx.insert(callEvaluations).values({
    businessId: input.businessId,
    callId: input.callId,
    evaluationVersion: VOICE_INTELLIGENCE_EVALUATION_VERSION,
    status: "pending",
    source: input.source ?? "ai",
    startedAt: new Date(),
  }).returning();
  if (!created) throw Object.assign(new Error("Could not create call evaluation."), { status: 500, code: "evaluation_create_failed" });
  return created;
}

/** Persists an AI-generated evaluation with dimension scores. Idempotent per call+version. */
export async function persistCallEvaluation(
  context: DomainContext,
  input: {
    userId: string;
    businessId: string;
    callId: string;
    dimensions: Array<{ dimension: EvaluationDimension; score: number | null; evidence: string | null; evidenceAvailable: boolean }>;
    overallScore: number | null;
    evidenceAvailable: boolean;
    source?: "ai" | "human";
  },
): Promise<{ evaluationId: string; dimensionsSaved: number }> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId });
    requireVoiceIntelligencePermission(role, "voice_intelligence.evaluations.view");
    await readCallInTransaction(tx, input.businessId, input.callId);
    const evaluation = await getOrCreateCallEvaluationInTransaction(tx, { businessId: input.businessId, callId: input.callId, ...(input.source ? { source: input.source } : {}) });
    if (evaluation.status === "completed") {
      // Idempotent: do not overwrite a completed evaluation.
      return { evaluationId: evaluation.id, dimensionsSaved: 0 };
    }
    await tx.update(callEvaluations).set({
      status: "completed",
      source: input.source ?? evaluation.source,
      overallScore: input.overallScore,
      evidenceAvailable: input.evidenceAvailable,
      completedAt: new Date(),
    }).where(eq(callEvaluations.id, evaluation.id));
    // Insert dimension scores (no duplicates expected since evaluation is new).
    for (const dim of input.dimensions) {
      await tx.insert(callEvaluationDimensions).values({
        businessId: input.businessId,
        evaluationId: evaluation.id,
        dimension: dim.dimension,
        score: dim.score,
        evidence: dim.evidence,
        evidenceAvailable: dim.evidenceAvailable,
        source: input.source ?? "ai",
      });
    }
    await tx.insert(auditLogs).values({
      businessId: input.businessId,
      actorUserId: input.userId,
      eventType: "voice_intelligence.evaluation.persisted",
      entityType: "call_evaluation",
      entityId: evaluation.id,
      payload: { callId: input.callId, dimensions: input.dimensions.length, overallScore: input.overallScore },
    });
    return { evaluationId: evaluation.id, dimensionsSaved: input.dimensions.length };
  });
}

/** Marks an evaluation as failed, idempotently. */
export async function markCallEvaluationFailed(
  context: DomainContext,
  input: { userId: string; businessId: string; callId: string; error: string },
): Promise<string | null> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId });
    requireVoiceIntelligencePermission(role, "voice_intelligence.evaluations.view");
    const evaluation = await getOrCreateCallEvaluationInTransaction(tx, { businessId: input.businessId, callId: input.callId });
    if (evaluation.status === "completed") return evaluation.id;
    await tx.update(callEvaluations).set({ status: "failed", processingError: input.error.slice(0, 2000), completedAt: new Date() }).where(eq(callEvaluations.id, evaluation.id));
    await tx.insert(auditLogs).values({
      businessId: input.businessId,
      actorUserId: input.userId,
      eventType: "voice_intelligence.evaluation.failed",
      entityType: "call_evaluation",
      entityId: evaluation.id,
      payload: { callId: input.callId, error: input.error.slice(0, 1000) },
    });
    return evaluation.id;
  });
}

/** Human review of an evaluation: correct score, add notes, mark reviewed. */
export async function reviewCallEvaluation(
  context: DomainContext,
  input: {
    userId: string;
    businessId: string;
    callId: string;
    overallScore?: number | null;
    reviewStatus?: ReviewStatus;
    notes: string | null;
  },
): Promise<{ evaluationId: string; reviewed: boolean }> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId });
    requireVoiceIntelligencePermission(role, "voice_intelligence.evaluations.review");
    const evaluation = await getOrCreateCallEvaluationInTransaction(tx, { businessId: input.businessId, callId: input.callId });
    if (evaluation.status !== "completed") throw Object.assign(new Error("Only completed evaluations can be reviewed."), { status: 409, code: "evaluation_not_completed" });
    const now = new Date();
    const updates: Record<string, unknown> = { source: "human", reviewedByUserId: input.userId, reviewedAt: now };
    if (input.overallScore !== undefined) updates.overallScore = input.overallScore;
    if (input.reviewStatus !== undefined) updates.status = input.reviewStatus;
    await tx.update(callEvaluations).set(updates).where(eq(callEvaluations.id, evaluation.id));
    if (input.notes) {
      await tx.insert(callEvaluationDimensions).values({
        businessId: input.businessId, evaluationId: evaluation.id, dimension: "human_review",
        score: null, evidence: input.notes, evidenceAvailable: true, source: "human",
      });
    }
    await tx.insert(auditLogs).values({
      businessId: input.businessId, actorUserId: input.userId, eventType: "voice_intelligence.evaluation.reviewed",
      entityType: "call_evaluation", entityId: evaluation.id,
      payload: { callId: input.callId, reviewStatus: input.reviewStatus, overallScore: input.overallScore, hasNotes: Boolean(input.notes) },
    });
    return { evaluationId: evaluation.id, reviewed: true };
  });
}

/** Gets an evaluation with its dimensions for a call. */
export async function getCallEvaluation(
  context: DomainContext,
  input: { userId: string; businessId: string; callId: string },
): Promise<{ evaluation: typeof callEvaluations.$inferSelect | null; dimensions: typeof callEvaluationDimensions.$inferSelect[] }> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId });
    requireVoiceIntelligencePermission(role, "voice_intelligence.evaluations.view");
    const [evaluation] = await tx.select().from(callEvaluations)
      .where(and(eq(callEvaluations.businessId, input.businessId), eq(callEvaluations.callId, input.callId), eq(callEvaluations.evaluationVersion, VOICE_INTELLIGENCE_EVALUATION_VERSION))).limit(1);
    if (!evaluation) return { evaluation: null, dimensions: [] };
    const dimensions = await tx.select().from(callEvaluationDimensions)
      .where(and(eq(callEvaluationDimensions.businessId, input.businessId), eq(callEvaluationDimensions.evaluationId, evaluation.id)))
      .orderBy(callEvaluationDimensions.createdAt);
    return { evaluation, dimensions };
  });
}

/** Persists or corrects sentiment/intent analysis for a call. */
export async function persistSentimentIntentAnalysis(
  context: DomainContext,
  input: {
    userId: string;
    businessId: string;
    callId: string;
    sentiment: SentimentLabel | null;
    sentimentConfidence: number | null;
    intent: IntentLabel | null;
    intentConfidence: number | null;
    source: "ai" | "human";
    evidence: string | null;
  },
): Promise<{ id: string }> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId });
    requireVoiceIntelligencePermission(role, "voice_intelligence.classifications.manage");
    await readCallInTransaction(tx, input.businessId, input.callId);
    const [existing] = await tx.select().from(sentimentIntentAnalyses)
      .where(and(eq(sentimentIntentAnalyses.businessId, input.businessId), eq(sentimentIntentAnalyses.callId, input.callId))).limit(1);
    const now = new Date();
    if (existing) {
      await tx.update(sentimentIntentAnalyses).set({
        sentiment: input.sentiment, sentimentConfidence: input.sentimentConfidence,
        intent: input.intent, intentConfidence: input.intentConfidence,
        source: input.source, evidence: input.evidence,
        ...(input.source === "human" ? { correctedByUserId: input.userId, correctedAt: now } : {}),
        updatedAt: now,
      }).where(eq(sentimentIntentAnalyses.id, existing.id));
      return { id: existing.id };
    }
    const [created] = await tx.insert(sentimentIntentAnalyses).values({
      businessId: input.businessId, callId: input.callId,
      sentiment: input.sentiment, sentimentConfidence: input.sentimentConfidence,
      intent: input.intent, intentConfidence: input.intentConfidence,
      source: input.source, evidence: input.evidence,
      ...(input.source === "human" ? { correctedByUserId: input.userId, correctedAt: now } : {}),
    }).returning({ id: sentimentIntentAnalyses.id });
    if (!created) throw Object.assign(new Error("Could not create sentiment/intent analysis."), { status: 500, code: "analysis_create_failed" });
    return { id: created.id };
  });
}

/** Records a knowledge gap from a call. Deduplicates by topic+call. */
export async function recordKnowledgeGap(
  context: DomainContext,
  input: {
    userId: string;
    businessId: string;
    callId: string;
    topic: string;
    question: string;
    evidence: string | null;
    suggestedImprovement: string | null;
  },
): Promise<{ id: string; isNew: boolean }> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId });
    requireVoiceIntelligencePermission(role, "voice_intelligence.knowledge_gaps.view");
    await readCallInTransaction(tx, input.businessId, input.callId);
    const now = new Date();
    // Deduplicate: same topic and call -> increment occurrence count, update last_seen.
    const [existing] = await tx.select().from(knowledgeGaps)
      .where(and(eq(knowledgeGaps.businessId, input.businessId), eq(knowledgeGaps.callId, input.callId), eq(knowledgeGaps.topic, input.topic))).limit(1);
    if (existing) {
      await tx.update(knowledgeGaps).set({
        occurrenceCount: sql`${knowledgeGaps.occurrenceCount} + 1`,
        lastSeenAt: now,
        evidence: input.evidence ?? existing.evidence,
        suggestedImprovement: input.suggestedImprovement ?? existing.suggestedImprovement,
      }).where(eq(knowledgeGaps.id, existing.id));
      return { id: existing.id, isNew: false };
    }
    const [created] = await tx.insert(knowledgeGaps).values({
      businessId: input.businessId, callId: input.callId,
      topic: input.topic, question: input.question, evidence: input.evidence,
      occurrenceCount: 1, suggestedImprovement: input.suggestedImprovement,
      firstSeenAt: now, lastSeenAt: now,
    }).returning({ id: knowledgeGaps.id });
    if (!created) throw Object.assign(new Error("Could not create knowledge gap."), { status: 500, code: "knowledge_gap_create_failed" });
    return { id: created.id, isNew: true };
  });
}

/** Creates an improvement recommendation. */
export async function createImprovementRecommendation(
  context: DomainContext,
  input: {
    userId: string;
    businessId: string;
    callId: string | null;
    category: RecommendationCategory;
    title: string;
    description: string;
    evidence: string;
    source: "ai" | "human";
  },
): Promise<{ id: string }> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId });
    requireVoiceIntelligencePermission(role, "voice_intelligence.recommendations.manage");
    if (input.callId) await readCallInTransaction(tx, input.businessId, input.callId);
    const [created] = await tx.insert(improvementRecommendations).values({
      businessId: input.businessId, callId: input.callId ?? null,
      category: input.category, title: input.title, description: input.description,
      evidence: input.evidence, source: input.source,
    }).returning({ id: improvementRecommendations.id });
    if (!created) throw Object.assign(new Error("Could not create improvement recommendation."), { status: 500, code: "recommendation_create_failed" });
    return { id: created.id };
  });
}

/** Dashboard summary counts from real call records. */
export async function getVoiceIntelligenceDashboard(
  context: DomainContext,
  input: { userId: string; businessId: string; from: Date; to: Date },
): Promise<{
  totalCalls: number;
  completedCalls: number;
  missedCalls: number;
  transferredCalls: number;
  bookedAppointments: number;
  averageDurationSeconds: number | null;
  evaluationsCompleted: number;
  evaluationsPending: number;
  knowledgeGapsPending: number;
  recommendationsOpen: number;
}> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId });
    requireVoiceIntelligencePermission(role, "voice_intelligence.view");
    const callRows = await tx.select({
      id: calls.id, status: calls.status, transferState: calls.transferState, disposition: calls.disposition,
      duration: sql<number>`coalesce(${calls.providerDurationSeconds}, 0)`,
    }).from(calls).where(and(
      eq(calls.businessId, input.businessId),
      gte(calls.startedAt, input.from),
      lt(calls.startedAt, input.to),
    ));
    let completedCalls = 0, missedCalls = 0, transferredCalls = 0, totalDuration = 0, durationCount = 0;
    for (const call of callRows) {
      if (call.status === "completed") { completedCalls += 1; }
      else if (call.status === "missed" || call.disposition && /miss|voicemail|busy|no_answer/i.test(call.disposition)) { missedCalls += 1; }
      if (call.transferState === "completed" || call.transferState === "referred") { transferredCalls += 1; }
      if (call.duration && call.duration > 0) { totalDuration += call.duration; durationCount += 1; }
    }
    const [evalStats] = await tx.select({
      completed: sql<number>`count(*) filter (where ${callEvaluations.status} = 'completed')`,
      pending: sql<number>`count(*) filter (where ${callEvaluations.status} = 'pending')`,
    }).from(callEvaluations).where(and(
      eq(callEvaluations.businessId, input.businessId),
      eq(callEvaluations.evaluationVersion, VOICE_INTELLIGENCE_EVALUATION_VERSION),
      gte(callEvaluations.startedAt, input.from),
      lt(callEvaluations.startedAt, input.to),
    ));
    const [gapStats] = await tx.select({
      pending: sql<number>`count(*) filter (where ${knowledgeGaps.reviewStatus} = 'pending')`,
    }).from(knowledgeGaps).where(and(
      eq(knowledgeGaps.businessId, input.businessId),
      gte(knowledgeGaps.firstSeenAt, input.from),
      lt(knowledgeGaps.firstSeenAt, input.to),
    ));
    const [recStats] = await tx.select({
      open: sql<number>`count(*) filter (where ${improvementRecommendations.status} = 'open')`,
    }).from(improvementRecommendations).where(and(
      eq(improvementRecommendations.businessId, input.businessId),
      gte(improvementRecommendations.createdAt, input.from),
      lt(improvementRecommendations.createdAt, input.to),
    ));
    return {
      totalCalls: callRows.length,
      completedCalls,
      missedCalls,
      transferredCalls,
      bookedAppointments: 0, // computed separately from appointments table if needed
      averageDurationSeconds: durationCount > 0 ? Math.round(totalDuration / durationCount) : null,
      evaluationsCompleted: Number(evalStats?.completed ?? 0),
      evaluationsPending: Number(evalStats?.pending ?? 0),
      knowledgeGapsPending: Number(gapStats?.pending ?? 0),
      recommendationsOpen: Number(recStats?.open ?? 0),
    };
  });
}
