import { eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";

import { auditLogs, businessInvitations, withBusinessTransaction } from "@Callivio/db";
import { inviteMember, removeMember, revokeInvitation, updateMemberRole, type DomainContext } from "@Callivio/domain";
import { isUuid } from "@Callivio/shared";
import { jsonError } from "@/lib/api-helpers";
import { enforceFixedWindow, fixedWindowLimit } from "@/lib/fixed-window-limit";
import { operatorRoute } from "@/lib/operator-request";

export const dynamic = "force-dynamic";

const roles = ["business_admin", "scheduler", "viewer"] as const;
type InviteRole = (typeof roles)[number];

type MemberRow = { membershipId: string; userId: string; name: string | null; email: string | null; role: string; status: string; joinedAt: string };

export const GET = operatorRoute(async ({ request, businessId, transaction }) => NextResponse.json(await transaction(async (tx) => {
  const [members, invitations] = await Promise.all([
    // RLS hides other users' rows from the app role, so read members through this function.
    tx.execute<MemberRow>(sql`select membership_id as "membershipId", user_id as "userId", name, email, role, status, joined_at as "joinedAt" from app.list_business_members(${businessId}::uuid)`),
    tx.select({ invitationId: businessInvitations.id, email: businessInvitations.email, role: businessInvitations.role, status: businessInvitations.status, transfersOwnership: businessInvitations.transfersOwnership, expiresAt: businessInvitations.expiresAt, invitedAt: businessInvitations.createdAt }).from(businessInvitations).where(eq(businessInvitations.businessId, businessId)),
  ]);
  const url = new URL(request.url);
  const optional = (key: string) => url.searchParams.get(key) ?? undefined;
  const search = optional("search")?.trim().toLowerCase();
  const role = optional("role");
  const status = optional("status");
  const limit = Math.min(Math.max(Math.trunc(Number(url.searchParams.get("limit") ?? 50)), 1), 100);
  const offset = Math.max(Math.trunc(Number(url.searchParams.get("offset") ?? 0)), 0);
  const allMembers = members.rows.map((member) => ({ ...member, joinedAt: new Date(member.joinedAt).toISOString() }));
  const matches = (item: { name?: string | null; email?: string | null; role: string; status: string }) =>
    (!search || item.name?.toLowerCase().includes(search) || item.email?.toLowerCase().includes(search))
    && (!role || item.role === role)
    && (!status || item.status === status);
  const filteredMembers = allMembers.filter(matches);
  const filteredInvitations = invitations.filter((invitation) => matches({ email: invitation.email, role: invitation.role, status: invitation.status }));
  const sorted = [...filteredMembers].sort((left, right) => optional("sort") === "name"
    ? (left.name ?? left.email ?? "").localeCompare(right.name ?? right.email ?? "")
    : Date.parse(right.joinedAt) - Date.parse(left.joinedAt));
  const summary = {
    totalMembers: allMembers.length,
    activeMembers: allMembers.filter((member) => member.status === "active").length,
    owners: allMembers.filter((member) => member.role === "business_owner" && member.status === "active").length,
    admins: allMembers.filter((member) => member.role === "business_admin" && member.status === "active").length,
    pendingInvitations: invitations.filter((invitation) => invitation.status === "pending").length,
  };
  return {
    members: sorted.slice(offset, offset + limit),
    invitations: filteredInvitations.slice(offset, offset + limit),
    summary,
    pagination: { limit, offset, total: filteredMembers.length, invitationTotal: filteredInvitations.length, hasNext: offset + limit < filteredMembers.length },
  };
})));

export const DELETE = operatorRoute(async ({ userId, businessId, body: input, domain }) => {
  const body = input as { membershipId?: string; invitationId?: string };
  if (!body.membershipId && !body.invitationId) return jsonError("A membershipId or invitationId is required.", 400);
  if (!isUuid(body.membershipId || body.invitationId)) return jsonError("membershipId or invitationId must be a UUID.", 400);
  if (body.membershipId) {
    await removeMember(domain, { userId, businessId, membershipId: body.membershipId });
    await audit(domain, userId, businessId, "team.member_removed", "business_membership", body.membershipId, {});
  } else {
    await revokeInvitation(domain, { userId, businessId, invitationId: body.invitationId! });
    await audit(domain, userId, businessId, "team.invitation_revoked", "business_invitation", body.invitationId!, {});
  }
  return NextResponse.json({ ok: true });
});

async function audit(domain: DomainContext, userId: string, businessId: string, eventType: string, entityType: string, entityId: string, payload: Record<string, unknown>): Promise<void> {
  await withBusinessTransaction(domain.db, { userId, businessId, actorType: "operator" }, async (tx) => {
    await tx.insert(auditLogs).values({ businessId, actorUserId: userId, eventType, entityType, entityId, payload });
  });
}

export const PATCH = operatorRoute(async ({ userId, businessId, body: input, domain }) => {
  if (!isUuid(input.membershipId) || typeof input.role !== "string" || !["business_admin", "scheduler", "viewer"].includes(input.role)) return jsonError("membershipId and an allowed role are required.", 400);
  const result = await updateMemberRole(domain, { userId, businessId, membershipId: input.membershipId, role: input.role as "business_admin" | "scheduler" | "viewer" });
  if (result === "not_found") return jsonError("Membership not found.", 404);
  if (result === "final_owner") return jsonError("The final owner cannot be changed.", 409);
  await audit(domain, userId, businessId, "team.member_role_changed", "business_membership", input.membershipId, { role: input.role });
  return NextResponse.json({ ok: true });
});

export const POST = operatorRoute(async ({ userId, businessId, body: input, domain }) => {
  if (typeof input.email !== "string" || !input.email.trim()) return jsonError("email is required.", 400);
  if (typeof input.role !== "string" || !roles.includes(input.role as InviteRole)) return jsonError("role is invalid.", 400);
  // Each invite sends an email, so cap how many one account can send.
  const limit = await enforceFixedWindow([fixedWindowLimit("team-invite", "user-hour", userId, 20, 60 * 60, "rate_limit_user_hour")]);
  if (!limit.allowed) return jsonError(limit.status === 429 ? "Too many invitations. Try again later." : "Invitation abuse protection is unavailable.", limit.status);
  const result = await inviteMember(domain, { userId, businessId, email: input.email, role: input.role as InviteRole });
  await audit(domain, userId, businessId, "team.invitation_created", "business_invitation", result.invitationId, { role: input.role });
  return NextResponse.json(result, { status: 201 });
});

