import { NextResponse } from "next/server";
import { z } from "zod";

import {
  saveServicePaymentRequirements,
  listServicePaymentRequirements,
} from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  serviceId: z.uuid(),
  paymentRequired: z.boolean().optional(),
  paymentMode: z.enum(["deposit", "full_payment", "balance", "optional"]).optional(),
  depositAmountMinor: z.number().int().min(0).optional().nullable(),
  depositPercent: z.number().int().min(1).max(100).optional().nullable(),
  depositRefundable: z.boolean().optional(),
}).strict();

/** Service payment requirements for a business. */
export const GET = operatorRoute(async ({ request, userId, businessId, domain }) => {
  const params = new URL(request.url).searchParams;
  const serviceId = params.get("serviceId");
  if (!serviceId) {
    return NextResponse.json({ error: "serviceId is required." }, { status: 400 });
  }
  const requirements = await listServicePaymentRequirements(domain, { userId, businessId });
  return NextResponse.json({ requirements });
});

/** Saves payment requirements for a service. */
export const PATCH = operatorRoute(async ({ body, userId, businessId, domain }) => {
  const input = bodySchema.parse(body);
  const saved = await saveServicePaymentRequirements(domain, {
    userId,
    businessId,
    serviceId: input.serviceId,
    paymentRequired: input.paymentRequired,
    paymentMode: input.paymentMode,
    depositAmountMinor: input.depositAmountMinor,
    depositPercent: input.depositPercent,
    depositRefundable: input.depositRefundable,
  } as Parameters<typeof saveServicePaymentRequirements>[1]);
  return NextResponse.json(saved);
});
