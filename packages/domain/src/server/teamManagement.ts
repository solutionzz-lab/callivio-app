import { createHash, randomBytes, randomUUID } from "node:crypto";

import { and, desc, eq, gt, inArray } from "drizzle-orm";

import { auditLogs, businessInvitations, businesses, enqueueOutbox, withBusinessTransaction } from "@Callivio/db";

import { requireBusinessAdmin } from "../authz";
import type { BusinessRole } from "./tenancy";
import type { DomainContext } from "./context";
import { invitationUrl } from "./tenancy";
import { lockBusinessTeam, updateMemberRoleInTransaction, type TeamChangeOutcome } from "./tenancy";

const TEAM_AUDIT_EVENTS = [
  "team.invitation_created",
  "team.invitation_resent",
  "team.invitation_accepted",
  "team.invitation_revoked",
  "team.member_role_changed",
  "team.member_removed",
] as const;

export type TeamActivity = { id: string; eventType: string; actorUserId: string | null; entityType: string; entityId: string | null; payload: Record<string, unknown>; createdAt: string };

/** Team membership audit entries, newest first, scoped to the business. */
export async function getTeamActivity(
  context: DomainContext,
  input: { userId: string; businessId: string; limit?: number },
): Promise<TeamActivity[]> {
  return await withBusinessTransaction(context.db, { ...input, actorType: "operator" }, async (tx) => {
    await requireBusinessAdmin(tx, { userId: input.userId, businessId: input.businessId });
    const limit = Math.min(Math.max(Math.trunc(input.limit ?? 50), 1), 100);
    const rows = await tx.select({
      id: auditLogs.id,
      eventType: auditLogs.eventType,
      actorUserId: auditLogs.actorUserId,
      entityType: auditLogs.entityType,
      entityId: auditLogs.entityId,
      payload: auditLogs.payload,
      createdAt: auditLogs.createdAt,
    }).from(auditLogs)
      .where(and(eq(auditLogs.businessId, input.businessId), inArray(auditLogs.eventType, [...TEAM_AUDIT_EVENTS])))
      .orderBy(desc(auditLogs.createdAt)).limit(limit);
    return rows.map((row) => ({ ...row, payload: row.payload ?? {}, createdAt: row.createdAt.toISOString() }));
  });
}

/** Dashboard role change. Owner assignment and final-owner removal stay protected in the transaction. */
export async function updateMemberRole(
  context: DomainContext,
  input: { userId: string; businessId: string; membershipId: string; role: Exclude<BusinessRole, "business_owner"> },
): Promise<TeamChangeOutcome> {
  return await withBusinessTransaction(context.db, { ...input, actorType: "operator" }, async (tx) => {
    await requireBusinessAdmin(tx, { userId: input.userId, businessId: input.businessId });
    const outcome = await updateMemberRoleInTransaction(tx, { businessId: input.businessId, membershipId: input.membershipId, role: input.role });
    if (outcome === "changed") {
      await tx.insert(auditLogs).values({ businessId: input.businessId, actorUserId: input.userId, eventType: "team.member_role_changed", entityType: "business_membership", entityId: input.membershipId, payload: { role: input.role } });
    }
    return outcome;
  });
}

/**
 * Sends a fresh invitation link for an existing pending invitation. The old
 * token is rotated so only the newest link works; no token is stored in plain
 * text and no token is written to the audit log.
 */
export async function resendInvitation(
  context: DomainContext,
  input: { userId: string; businessId: string; invitationId: string },
): Promise<{ invitationId: string; expiresAt: string } | null> {
  return await withBusinessTransaction(context.db, { ...input, actorType: "operator" }, async (tx) => {
    await requireBusinessAdmin(tx, { userId: input.userId, businessId: input.businessId });
    await lockBusinessTeam(tx, input.businessId);
    const [invitation] = await tx.select().from(businessInvitations)
      .where(and(eq(businessInvitations.id, input.invitationId), eq(businessInvitations.businessId, input.businessId), eq(businessInvitations.status, "pending"), gt(businessInvitations.expiresAt, new Date()))).limit(1);
    if (!invitation) return null;
    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await tx.update(businessInvitations).set({ tokenHash, expiresAt, updatedAt: new Date() }).where(eq(businessInvitations.id, invitation.id));
    const [business] = await tx.select({ name: businesses.name }).from(businesses).where(eq(businesses.id, input.businessId)).limit(1);
    await enqueueOutbox(tx, {
      topic: "email.send",
      businessId: input.businessId,
      aggregateType: "business_invitation",
      aggregateId: invitation.id,
      dedupeKey: `invitation:${invitation.id}:resend:${randomUUID()}`,
      payload: {
        invitationId: invitation.id,
        email: invitation.normalizedEmail,
        token,
        template: "invitation",
        url: invitationUrl(token),
        variables: { url: invitationUrl(token), businessName: business?.name ?? "" },
        brand: { kind: "business", businessId: input.businessId },
        replyTo: null,
      },
    });
    await tx.insert(auditLogs).values({ businessId: input.businessId, actorUserId: input.userId, eventType: "team.invitation_resent", entityType: "business_invitation", entityId: invitation.id, payload: { role: invitation.role } });
    return { invitationId: invitation.id, expiresAt: expiresAt.toISOString() };
  });
}
