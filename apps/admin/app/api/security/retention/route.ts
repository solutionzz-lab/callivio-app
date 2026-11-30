import { NextResponse } from "next/server";

import { operatorRoute } from "@/lib/operator-request";

export const dynamic = "force-dynamic";

const CATEGORIES = ["messages", "transcripts", "recordings", "follow_ups"] as const;

/** Read-only view of the effective deployment retention policy. No policy is invented here. */
export const GET = operatorRoute(async () => {
  let configured: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(process.env.CONTENT_RETENTION_POLICY_JSON ?? "{}");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) configured = parsed as Record<string, unknown>;
  } catch {
    configured = {};
  }
  return NextResponse.json({
    enabled: process.env.CONTENT_RETENTION_ENABLED !== "false",
    categories: CATEGORIES.map((category) => {
      const value = configured[category];
      return { category, days: typeof value === "number" && value > 0 ? value : null };
    }),
    note: "Platform-managed retention. Business-configurable policies and legal holds require a product and legal decision.",
  });
});
