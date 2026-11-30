import { NextResponse } from "next/server";
import { z } from "zod";

import { getPublicOpenings } from "@Callivio/domain";
import { createDomainContext } from "@/lib/domain-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/u),
  serviceId: z.uuid(),
  date: z.iso.date(),
  staffId: z.uuid().optional(),
});

export async function GET(request: Request): Promise<Response> {
  const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return NextResponse.json({ error: "Invalid availability request." }, { status: 400 });
  const result = await getPublicOpenings(createDomainContext(), {
    slug: parsed.data.slug,
    serviceId: parsed.data.serviceId,
    dates: [parsed.data.date],
    ...(parsed.data.staffId ? { staffId: parsed.data.staffId } : {}),
  });
  if (!result) return NextResponse.json({ error: "Booking page not available." }, { status: 404 });
  return NextResponse.json(result);
}
