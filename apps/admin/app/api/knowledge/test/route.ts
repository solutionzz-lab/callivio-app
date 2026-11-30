import { NextResponse } from "next/server";
import { z } from "zod";

import { searchKnowledgeEvidence } from "@Callivio/domain";
import { jsonError } from "@/lib/api-helpers";
import { operatorRoute } from "@/lib/operator-request";

export const dynamic = "force-dynamic";

const testSchema = z.object({
  query: z.string().trim().min(1).max(2000),
  agentId: z.uuid().optional(),
});

/**
 * Retrieval-only knowledge test. It returns the passages the receptionist would
 * receive, never a generated answer, so a test can never be mistaken for a
 * customer interaction or fabricate a source.
 */
export const POST = operatorRoute(async ({ userId, businessId, body, domain }) => {
  const input = testSchema.parse(body);
  const result = await searchKnowledgeEvidence(domain, {
    userId,
    businessId,
    query: input.query,
    agentId: input.agentId ?? null,
    limit: 6,
  });
  if (result.outcome === "unavailable") return jsonError("Knowledge retrieval is unavailable right now.", 503, "knowledge_unavailable");
  return NextResponse.json({
    outcome: result.outcome,
    mode: result.mode,
    durationMs: Math.round(result.durationMs),
    matches: result.matches.map((match) => ({
      chunkId: match.chunkId,
      title: match.title,
      excerpt: match.content.slice(0, 600),
      sourceUrl: match.sourceUrl ?? null,
      sequence: match.sequence ?? null,
    })),
  });
});
