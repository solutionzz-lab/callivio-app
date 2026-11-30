import { NextResponse } from "next/server";

import { createPrivacyRequest, listPrivacyRequests, type PrivacyRequestKind } from "@Callivio/domain";
import { jsonError } from "@/lib/api-helpers";
import { operatorRoute } from "@/lib/operator-request";

export const dynamic = "force-dynamic";

export const GET = operatorRoute(async ({ request, userId, businessId, domain }) => {
  const limit = Number(new URL(request.url).searchParams.get("limit") ?? 20);
  return NextResponse.json(await listPrivacyRequests(domain, { userId, businessId, limit: Number.isFinite(limit) ? limit : 20 }));
});

export const POST = operatorRoute(async ({ userId, businessId, body, domain }) => {
  if (body.kind !== "export" && body.kind !== "delete") return jsonError("kind must be export or delete.", 400, "invalid_request");
  const metadata = body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata) ? (body.metadata as Record<string, unknown>) : {};
  const request = await createPrivacyRequest(domain, { userId, businessId, kind: body.kind as PrivacyRequestKind, metadata });
  return NextResponse.json({ request }, { status: 201 });
});
