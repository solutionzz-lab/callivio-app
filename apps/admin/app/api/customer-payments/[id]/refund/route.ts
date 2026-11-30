import { NextResponse } from "next/server";
import { z } from "zod";

import { refundPayment } from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  amountMinor: z.number().int().min(1),
  reason: z.string().min(1).max(255),
  internalReason: z.string().max(500).optional().nullable(),
  idempotencyKey: z.string().min(8).max(120),
}).strict();

/** Refunds a customer payment. Requires payment settings manage permission. */
export const POST = operatorRoute<{ id: string }>(async ({ body, userId, businessId, domain }, { id }) => {
  const input = bodySchema.parse(body);
  const result = await refundPayment(domain, {
    userId,
    businessId,
    paymentId: id,
    amountMinor: input.amountMinor,
    reason: input.reason,
    internalReason: input.internalReason ?? null,
    idempotencyKey: input.idempotencyKey,
  });
  return NextResponse.json(result, { status: 201 });
});
