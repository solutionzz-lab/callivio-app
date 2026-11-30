import { NextResponse } from "next/server";
import { z } from "zod";

import { confirmPayment } from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  providerTransactionId: z.string().min(1).max(255),
  amountMinor: z.number().int().min(1).optional(),
}).strict();

/** Confirms a payment after provider success. Server-side only. */
export const POST = operatorRoute<{ id: string }>(async ({ body, userId, businessId, domain }, { id }) => {
  const input = bodySchema.parse(body);
  const payment = await confirmPayment(domain, {
    userId,
    businessId,
    id,
    providerTransactionId: input.providerTransactionId,
    ...(input.amountMinor !== undefined ? { amountMinor: input.amountMinor } : {}),
  });
  return NextResponse.json({ id: payment.id, paymentReference: payment.paymentReference, status: payment.status });
});
