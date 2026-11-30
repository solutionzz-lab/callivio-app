import { NextResponse } from "next/server";
import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";

import { auditLogs, feedbackTemplates, withBusinessTransaction } from "@Callivio/db";
import { FEEDBACK_TEMPLATE_KINDS, requireBusinessMembership, requireFeedbackPermission } from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  kind: z.enum(FEEDBACK_TEMPLATE_KINDS),
  channel: z.enum(["sms", "email"]),
  body: z.string().min(1).max(1600),
  enabled: z.boolean().optional(),
}).strict();

/** Versioned feedback templates. Automation stays disabled until explicitly enabled. */
export const GET = operatorRoute(async ({ userId, businessId, domain }) => {
  const rows = await withBusinessTransaction(domain.db, { userId, businessId, actorType: "operator" }, async (tx) => {
    await requireBusinessMembership(tx, { userId, businessId });
    return await tx.select().from(feedbackTemplates).where(eq(feedbackTemplates.businessId, businessId))
      .orderBy(desc(feedbackTemplates.createdAt)).limit(200);
  });
  return NextResponse.json({ templates: rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })) });
});

export const POST = operatorRoute(async ({ body, userId, businessId, domain }) => {
  const input = bodySchema.parse(body);
  const saved = await withBusinessTransaction(domain.db, { userId, businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, { userId, businessId });
    requireFeedbackPermission(role, "feedback.templates.manage");
    const [latest] = await tx.select({ version: feedbackTemplates.version }).from(feedbackTemplates)
      .where(and(eq(feedbackTemplates.businessId, businessId), eq(feedbackTemplates.kind, input.kind), eq(feedbackTemplates.channel, input.channel)))
      .orderBy(desc(feedbackTemplates.version)).limit(1);
    const [row] = await tx.insert(feedbackTemplates).values({
      businessId, kind: input.kind, channel: input.channel, body: input.body.trim(),
      enabled: input.enabled ?? false, version: (latest?.version ?? 0) + 1,
    }).returning();
    if (!row) throw new Error("Could not save template.");
    await tx.insert(auditLogs).values({
      businessId, actorUserId: userId, eventType: "feedback.template.saved",
      entityType: "feedback_template", entityId: row.id,
      payload: { kind: input.kind, channel: input.channel, version: row.version, enabled: row.enabled },
    });
    return row;
  });
  return NextResponse.json({ id: saved.id, version: saved.version }, { status: 201 });
});