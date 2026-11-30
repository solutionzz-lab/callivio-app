import { NextResponse } from "next/server";
import { z } from "zod";

import { cancelPublicBooking, getBookingByToken, reschedulePublicBooking } from "@Callivio/domain";
import { createDomainContext } from "@/lib/domain-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  token: z.string().min(16).max(200),
  action: z.enum(["view", "cancel", "reschedule"]),
  startsAt: z.iso.datetime().optional(),
  reason: z.string().max(500).nullable().optional(),
}).strict();

export async function POST(request: Request): Promise<Response> {
  try {
    const input = bodySchema.parse(await request.json());
    const domain = createDomainContext();
    if (input.action === "view") {
      return NextResponse.json({ booking: await getBookingByToken(domain, input.token, "manage") });
    }
    if (input.action === "cancel") {
      return NextResponse.json(await cancelPublicBooking(domain, { token: input.token }));
    }
    if (!input.startsAt) return NextResponse.json({ error: "startsAt is required." }, { status: 400 });
    return NextResponse.json(await reschedulePublicBooking(domain, { token: input.token, startsAt: input.startsAt }));
  } catch (error) {
    const err = error as Error & { status?: number; code?: string };
    return NextResponse.json({ error: err.message, code: err.code }, { status: err.status ?? 400 });
  }
}
