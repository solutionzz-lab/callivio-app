import { NextResponse } from "next/server";

import { listCalls } from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const dynamic = "force-dynamic";

export const GET = operatorRoute(async ({ request, userId, businessId, domain }) => {
  const url = new URL(request.url);
  const limit = Number(url.searchParams.get("limit") ?? 50);
  const offset = Number(url.searchParams.get("offset") ?? 0);
  const optional = (key: string) => url.searchParams.get(key) ?? undefined;
  const filters = {
    ...(optional("search") ? { search: optional("search")! } : {}),
    ...(optional("from") ? { from: optional("from")! } : {}),
    ...(optional("to") ? { to: optional("to")! } : {}),
    ...(optional("status") ? { status: optional("status")! } : {}),
    ...(optional("transport") ? { transport: optional("transport")! } : {}),
    ...(optional("agentId") ? { agentId: optional("agentId")! } : {}),
    ...(optional("outcomeKind") ? { outcomeKind: optional("outcomeKind")! } : {}),
    ...(optional("category") ? { category: optional("category")! } : {}),
    ...(optional("sort") ? { sort: optional("sort")! } : {}),
    ...(Number.isFinite(limit) ? { limit } : {}),
    ...(Number.isFinite(offset) ? { offset } : {}),
  };
  return NextResponse.json(await listCalls(domain, { userId, businessId, ...filters }));
});

