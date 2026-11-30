import { NextResponse } from "next/server";
import { z } from "zod";

import { createPublicBooking, getPublicBookingPage } from "@Callivio/domain";
import { createDomainContext } from "@/lib/domain-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const slugSchema = z.object({ slug: z.string().min(1).max(120).regex(/^[a-z0-9-]+$/u) });
const bookingSchema = slugSchema.extend({
  serviceId: z.uuid(),
  startsAt: z.iso.datetime(),
  contactName: z.string().min(1).max(160),
  contactPhone: z.string().min(5).max(32),
  contactEmail: z.email().max(200).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
  staffId: z.uuid().optional().nullable(),
  idempotencyKey: z.string().min(8).max(120),
  policyAccepted: z.literal(true),
}).strict();

export async function GET(request: Request): Promise<Response> {
  const parsed = slugSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return NextResponse.json({ error: "Invalid booking page." }, { status: 400 });
  const page = await getPublicBookingPage(createDomainContext(), parsed.data.slug);
  if (!page) return NextResponse.json({ error: "Booking page not available." }, { status: 404 });
  return NextResponse.json(page);
}

export async function POST(request: Request): Promise<Response> {
  try {
    const input = bookingSchema.parse(await request.json());
    const result = await createPublicBooking(createDomainContext(), {
      slug: input.slug, serviceId: input.serviceId, startsAt: input.startsAt,
      contactName: input.contactName, contactPhone: input.contactPhone,
      ...(input.contactEmail !== undefined ? { contactEmail: input.contactEmail } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...(input.staffId !== undefined ? { staffId: input.staffId } : {}),
      idempotencyKey: input.idempotencyKey,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const err = error as Error & { status?: number; code?: string };
    return NextResponse.json({ error: err.message ?? "Booking could not be completed.", code: err.code ?? "booking_failed" }, { status: err.status ?? 400 });
  }
}
