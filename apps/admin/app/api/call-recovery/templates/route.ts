import { NextResponse } from "next/server";
import { z } from "zod";

import { listRecoveryTemplates, RECOVERY_TEMPLATE_KINDS, saveRecoveryTemplate } from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  kind: z.enum(RECOVERY_TEMPLATE_KINDS),
  channel: z.enum(["sms", "email"]),
  body: z.string().min(1).max(1600),
}).strict();

/** Follow-up message templates. Each save creates a new version. */
export const GET = operatorRoute(async ({ userId, businessId, domain }) => {
  return NextResponse.json({ templates: await listRecoveryTemplates(domain, { userId, businessId }) });
});

export const POST = operatorRoute(async ({ body, userId, businessId, domain }) => {
  const input = bodySchema.parse(body);
  const saved = await saveRecoveryTemplate(domain, { userId, businessId, ...input });
  return NextResponse.json(saved, { status: 201 });
});