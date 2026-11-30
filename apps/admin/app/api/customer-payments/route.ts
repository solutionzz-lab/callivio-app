import { NextResponse } from "next/server";
import { z } from "zod";

import {
  createPaymentIntent,
  listCustomerPayments,
  PAYMENT_MODES,
} from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  status: z.string().max(32).optional(),
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
  serviceId: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  cursor: z.string().max(40).optional(),
}).strict();

const bodySchema = z.object({
  appointmentId: z.uuid(),
  contactId: z.uuid(),
  amountMinor: z.number().int().min(1),
  currency: z.string().length(3).default("usd"),
  paymentMode: z.enum(PAYMENT_MODES).default("full_payment"),
  idempotencyKey: z.string().min(8).max(120),
}).strict();

/** Customer payment transactions for a business. */
export const GET = operatorRoute(async ({ request, userId, businessId, domain }) => {
  const params = new URL(request.url).searchParams;
  const query = querySchema.parse(Object.fromEntries(["status", "from", "to", "serviceId", "limit", "cursor"].flatMap((name) => {
    const value = params.get(name);
    return value ? [[name, value]] : [];
  })));
  const page = await listCustomerPayments(domain, {
    userId,
    businessId,
    ...(query.status !== undefined ? { status: query.status as string } : {}),
    ...(query.from ? { from: new Date(query.from) } : {}),
    ...(query.to ? { to: new Date(query.to) } : {}),
    ...(query.serviceId ? { serviceId: query.serviceId } : {}),
    ...(query.limit ? { limit: query.limit } : {}),
    ...(query.cursor ? { cursor: query.cursor } : {}),
  });
  return NextResponse.json(page);
});

/** Creates a payment intent for an appointment. Returns a payment reference. */
export const POST = operatorRoute(async ({ body, userId, businessId, domain }) => {
  const input = bodySchema.parse(body);
  const result = await createPaymentIntent(domain, {
    userId,
    businessId,
    appointmentId: input.appointmentId,
    contactId: input.contactId,
    amountMinor: input.amountMinor,
    currency: input.currency,
    paymentMode: input.paymentMode,
    idempotencyKey: input.idempotencyKey,
  });
  return NextResponse.json(result, { status: 201 });
});
