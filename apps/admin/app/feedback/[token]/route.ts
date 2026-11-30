import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Feedback links use a short, locale-free path and open the localized form. */
export async function GET(request: Request, context: { params: Promise<{ token: string }> }): Promise<Response> {
  const { token } = await context.params;
  const url = new URL(`/en/feedback/${encodeURIComponent(token)}`, request.url);
  return NextResponse.redirect(url, 307);
}