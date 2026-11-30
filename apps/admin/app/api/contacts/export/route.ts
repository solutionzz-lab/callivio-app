import { listContacts, recordContactExport } from "@Callivio/domain";
import { isCrmSegment, isLeadStage } from "@Callivio/shared";
import { operatorRoute } from "@/lib/operator-request";

export const dynamic = "force-dynamic";

const MAX_EXPORT_ROWS = 5_000;
const FIELDS = ["name", "phone", "email", "leadStatus", "callCount", "messageCount", "appointmentCount", "lastInteractionAt", "createdAt"] as const;

/** Prefix spreadsheet formula starters and quote every cell. */
export function cell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = String(value).replace(/[\r\n]+/g, " ");
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

export const GET = operatorRoute(async ({ request, userId, businessId, domain }) => {
  const url = new URL(request.url);
  const search = url.searchParams.get("search")?.trim().slice(0, 120);
  const leadStatus = url.searchParams.get("leadStatus") ?? undefined;
  const segment = url.searchParams.get("segment") ?? undefined;
  const from = url.searchParams.get("from") ?? undefined;
  const to = url.searchParams.get("to") ?? undefined;
  const rows = [];
  let offset = 0;
  while (rows.length < MAX_EXPORT_ROWS) {
    const page = await listContacts(domain, { userId, businessId, ...(search ? { search } : {}), ...(isLeadStage(leadStatus) ? { leadStatus } : {}), ...(isCrmSegment(segment) ? { segment } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}), limit: 100, offset });
    rows.push(...page.contacts);
    if (!page.pagination.hasNext) break;
    offset += page.pagination.limit;
  }
  const exported = rows.slice(0, MAX_EXPORT_ROWS);
  await recordContactExport(domain, { userId, businessId, count: exported.length, fields: [...FIELDS] });
  const lines = [FIELDS.join(","), ...exported.map((row) => FIELDS.map((field) => cell(field === "lastInteractionAt" || field === "createdAt" ? row[field]?.toISOString?.() ?? "" : row[field])).join(","))];
  return new Response(`\uFEFF${lines.join("\r\n")}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="contacts.csv"',
      "Cache-Control": "no-store",
    },
  });
});
