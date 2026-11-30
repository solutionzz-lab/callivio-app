import { createHash } from "node:crypto";

import { NextResponse } from "next/server";

import { acceptInvitation, previewInvitation } from "@Callivio/domain";
import { eq } from "drizzle-orm";

import { auditLogs, businessInvitations, withBusinessTransaction } from "@Callivio/db";
import { asApiResponse, jsonError } from "@/lib/api-helpers";
import { createDomainContext } from "@/lib/domain-context";
import { signedInRoute } from "@/lib/operator-request";
import { withStripeConnect } from "@/lib/stripe-connect";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** What an invitation's link shows before sign-in, with the package its owner pays for when it's sold one. */
export async function GET(request: Request) {
  try {
    const token = new URL(request.url).searchParams.get("token")?.trim();
    if (!token) return NextResponse.json({ invitation: null });
    const tokenHash = createHash("sha256").update(token).digest("hex");
    return NextResponse.json({ invitation: await previewInvitation(withStripeConnect(createDomainContext()), { tokenHash }) });
  } catch (error) {
    return asApiResponse(error);
  }
}

export const POST = signedInRoute(async ({ session, userId, body, domain }) => {
  if (typeof body.token !== "string") return jsonError("An invitation token is required.", 400);
  const tokenHash = createHash("sha256").update(body.token).digest("hex");
  const result = await acceptInvitation(domain, { userId, tokenHash, email: session.user.email, emailVerified: session.user.emailVerified });
  await withBusinessTransaction(domain.db, { userId, businessId: result.businessId, actorType: "operator" }, async (tx) => {
    const [invitation] = await tx.select({ id: businessInvitations.id }).from(businessInvitations).where(eq(businessInvitations.tokenHash, tokenHash)).limit(1);
    if (invitation) await tx.insert(auditLogs).values({ businessId: result.businessId, actorUserId: userId, eventType: "team.invitation_accepted", entityType: "business_invitation", entityId: invitation.id, payload: { role: result.role } });
  });
  return NextResponse.json(result);
});

