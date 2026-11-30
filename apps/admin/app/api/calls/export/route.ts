import { listCalls, recordCallExport } from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const dynamic = "force-dynamic";

const MAX_EXPORT_ROWS = 5_000;
const FIELDS = ["id", "providerCallId", "startedAt", "endedAt", "durationSeconds", "status", "transport", "disposition", "outcome", "agentName", "contactName", "contactPhone", "recordingState", "transcriptAvailable"] as const;

/** Prefix spreadsheet formula starters and quote every cell. */
export function cell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = String(value).replace(/[\r\n]+/g, " ");
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

function value(row: Record<string, unknown>, field: (typeof FIELDS)[number]): unknown {
  if (field === "outcome") {
    const outcome = row.outcome as { kind?: string } | null;
    return outcome?.kind ?? "none";
  }
  if (field === "durationSeconds") return row.providerDurationSeconds ?? "";
  if (field === "transcriptAvailable") return Boolean(row.transcriptPreview);
  if (field === "startedAt" || field === "endedAt") return row[field] ? new Date(String(row[field])).toISOString() : "";
  return row[field];
}

export const GET = operatorRoute(async ({ request, userId, businessId, domain }) => {
  const url = new URL(request.url);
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
  };
  const rows: Array<Record<string, unknown>> = [];
  let offset = 0;
  while (rows.length < MAX_EXPORT_ROWS) {
    const page = await listCalls(domain, { userId, businessId, ...filters, limit: 100, offset });
    rows.push(...page.calls);
    if (!page.pagination.hasNext) break;
    offset += page.pagination.limit;
  }
  const exported = rows.slice(0, MAX_EXPORT_ROWS);
  await recordCallExport(domain, { userId, businessId, count: exported.length, fields: [...FIELDS] });
  const lines = [FIELDS.join(","), ...exported.map((row) => FIELDS.map((field) => cell(value(row, field))).join(","))];
  return new Response(`\uFEFF${lines.join("\r\n")}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="calls.csv"',
      "Cache-Control": "no-store",
    },
  });
});
