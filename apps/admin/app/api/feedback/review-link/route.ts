import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";

import { publicReviewLinks, withBusinessTransaction } from "@Callivio/db";
import { requireBusinessMembership, requireFeedbackPermission } from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  url: z.url().refine((value) => value.startsWith("https://"), "Use an HTTPS review URL."),
  verified: z.boolean().optional(),
}).strict();

/** The official public review destination. No provider API and no auto-posting. */
export const GET = operatorRoute(async ({ userId, businessId, domain }) => {
  const row = await withBusinessTransaction(domain.db, { userId, businessId, actorType: "operator" }, async (tx) => {
    await requireBusinessMembership(tx, { userId, businessId });
    const [found] = await tx.select().from(publicReviewLinks)
      .where(and(eq(publicReviewLinks.businessId, businessId), eq(publicReviewLinks.provider, "google"))).limit(1);
    return found ?? null;
  });
  return NextResponse.json({ link: row ? { url: row.url, verified: row.verified } : null, providerConnected: false });
});

export const POST = operatorRoute(async ({ body, userId, businessId, domain }) => {
  const input = bodySchema.parse(body);
  const saved = await withBusinessTransaction(domain.db, { userId, businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, { userId, businessId });
    requireFeedbackPermission(role, "feedback.public_reviews.view");
    const [row] = await tx.insert(publicReviewLinks).values({
      businessId, provider: "google", url: input.url, verified: input.verified ?? false,
    }).onConflictDoUpdate({
      target: [publicReviewLinks.businessId, publicReviewLinks.provider],
      set: { url: input.url, verified: input.verified ?? false, updatedAt: new Date() },
    }).returning();
    if (!row) throw new Error("Could not save review link.");
    return row;
  });
  return NextResponse.json({ url: saved.url, verified: saved.verified });
});