import { NextResponse } from "next/server";
import { z } from "zod";

import { getFeedbackRequestByToken, submitCustomerFeedback } from "@Callivio/domain";
import { createDomainContext } from "@/lib/domain-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  token: z.string().min(16).max(200),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(2000).nullable().optional(),
}).strict();

function fail(error: unknown): Response {
  const err = error as { status?: number; code?: string; message?: string };
  return NextResponse.json({ error: err.message ?? "Request failed.", code: err.code ?? "feedback_error" }, { status: err.status ?? 400 });
}

/** Public token check. No session and no customer identity is required. */
export async function GET(request: Request): Promise<Response> {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  if (token.length < 16 || token.length > 200) return NextResponse.json({ valid: false });
  try {
    const found = await getFeedbackRequestByToken(createDomainContext(), token);
    return NextResponse.json({ valid: Boolean(found), interactionType: found?.interactionType ?? null });
  } catch {
    return NextResponse.json({ valid: false });
  }
}

/** Public submission. One valid response per request token. */
export async function POST(request: Request): Promise<Response> {
  try {
    const input = bodySchema.parse(await request.json());
    const result = await submitCustomerFeedback(createDomainContext(), {
      token: input.token, rating: input.rating, comment: input.comment ?? null,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return fail(error);
  }
}