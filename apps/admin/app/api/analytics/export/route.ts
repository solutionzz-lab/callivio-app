import { and, desc, eq, gte, ilike, lte } from "drizzle-orm";
import { NextResponse } from "next/server";

import { appointments, auditLogs, contacts as contactsTable, services, staff } from "@Callivio/db";
import { hasMinimumRole, listCalls, listContacts } from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const dynamic = "force-dynamic";

const REPORTS = ["calls", "missed_calls", "ai_performance", "appointments", "customers"] as const;
type ReportType = (typeof REPORTS)[number];
const MAX_ROWS = 5_000;

/** Prefix spreadsheet formula starters and quote every cell. */
export function cell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = String(value).replace(/[\r\n]+/g, " ");
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

export const GET = operatorRoute(async ({ request, userId, businessId, domain, transaction }) => {
  const url = new URL(request.url);
  const reportType = url.searchParams.get("reportType") as ReportType | null;
  if (!reportType || !REPORTS.includes(reportType)) return NextResponse.json({ error: "Invalid report type." }, { status: 400 });
  const from = url.searchParams.get("from") ?? undefined;
  const to = url.searchParams.get("to") ?? undefined;
  const search = url.searchParams.get("search")?.trim().slice(0, 120) ?? undefined;
  const category = reportType === "missed_calls" ? "missed" : reportType === "ai_performance" ? "ai_answered" : undefined;

  const columns: Record<ReportType, readonly string[]> = {
    calls: ["id", "startedAt", "contactName", "contactPhone", "status", "disposition", "outcome", "agentName", "durationSeconds", "recordingState"],
    missed_calls: ["id", "startedAt", "contactName", "contactPhone", "status", "disposition", "agentName", "durationSeconds"],
    ai_performance: ["id", "startedAt", "contactName", "contactPhone", "status", "disposition", "agentName", "durationSeconds", "outcome"],
    appointments: ["id", "startsAt", "status", "serviceName", "staffName", "sourceChannel", "contactName", "createdAt"],
    customers: ["id", "name", "phone", "email", "leadStatus", "callCount", "appointmentCount", "lastInteractionAt", "createdAt"],
  };
  const rows: Array<Record<string, unknown>> = [];

  if (reportType === "appointments") {
    const conditions = [eq(appointments.businessId, businessId)];
    if (from) { const value = new Date(from); if (!Number.isNaN(value.getTime())) conditions.push(gte(appointments.createdAt, value)); }
    if (to) { const value = new Date(to); if (!Number.isNaN(value.getTime())) conditions.push(lte(appointments.createdAt, value)); }
    if (search) conditions.push(ilike(contactsTable.name, `%${search}%`));
    rows.push(...await domain.db.select({
      id: appointments.id,
      startsAt: appointments.startsAt,
      status: appointments.status,
      serviceName: services.name,
      staffName: staff.name,
      sourceChannel: appointments.sourceChannel,
      contactName: contactsTable.name,
      createdAt: appointments.createdAt,
    }).from(appointments)
      .innerJoin(services, and(eq(services.id, appointments.serviceId), eq(services.businessId, businessId)))
      .leftJoin(staff, and(eq(staff.id, appointments.staffId), eq(staff.businessId, businessId)))
      .leftJoin(contactsTable, and(eq(contactsTable.id, appointments.contactId), eq(contactsTable.businessId, businessId)))
      .where(and(...conditions)).orderBy(desc(appointments.createdAt)).limit(MAX_ROWS));
  } else if (reportType === "customers") {
    let offset = 0;
    while (rows.length < MAX_ROWS) {
      const page = await listContacts(domain, { userId, businessId, ...(search ? { search } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}), limit: 100, offset });
      rows.push(...page.contacts);
      if (!page.pagination.hasNext) break;
      offset += page.pagination.limit;
    }
  } else {
    let offset = 0;
    while (rows.length < MAX_ROWS) {
      const page = await listCalls(domain, { userId, businessId, ...(search ? { search } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}), ...(category ? { category } : {}), limit: 100, offset });
      rows.push(...page.calls);
      if (!page.pagination.hasNext) break;
      offset += page.pagination.limit;
    }
  }

  const exported = rows.slice(0, MAX_ROWS);
  const fields = [...columns[reportType]];
  const value = (row: Record<string, unknown>, field: string) => {
    if (field === "outcome") return (row.outcome as { kind?: string } | null)?.kind ?? "";
    if (field === "durationSeconds") return row.providerDurationSeconds ?? "";
    const raw = row[field];
    return raw instanceof Date ? raw.toISOString() : raw ?? "";
  };
  const lines = [fields.join(","), ...exported.map((row) => fields.map((field) => cell(value(row, field))).join(","))];
  await transaction(async (tx, role) => {
    if (!hasMinimumRole(role, "scheduler")) return;
    await tx.insert(auditLogs).values({ businessId, actorUserId: userId, eventType: "analytics.exported", entityType: "report", entityId: null, payload: { reportType, count: exported.length, fields, from: from ?? null, to: to ?? null, timezone: url.searchParams.get("timezone") ?? null } });
  });
  return new Response(`\uFEFF${lines.join("\r\n")}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${reportType}.csv"`,
      "Cache-Control": "no-store",
    },
  });
});
