import { and, desc, eq, gte, isNull, lte, sql } from "drizzle-orm";
import { NextResponse } from "next/server";

import { appointments, contacts, services } from "@Callivio/db";
import { operatorRoute } from "@/lib/operator-request";

export const dynamic = "force-dynamic";

/**
 * Real CRM, appointment and service counts for the selected period. Call
 * metrics stay in /api/analytics; this endpoint does not duplicate them.
 */
export const GET = operatorRoute(async ({ request, businessId, transaction }) => transaction(async (tx) => {
  const url = new URL(request.url);
  const toRaw = url.searchParams.get("to");
  const fromRaw = url.searchParams.get("from");
  const to = toRaw && !Number.isNaN(Date.parse(toRaw)) ? new Date(toRaw) : new Date();
  const from = fromRaw && !Number.isNaN(Date.parse(fromRaw)) ? new Date(fromRaw) : new Date(to.getTime() - 30 * 86_400_000);
  const period = and(isNull(contacts.archivedAt), gte(contacts.createdAt, from), lte(contacts.createdAt, to));
  const active = and(eq(contacts.businessId, businessId), isNull(contacts.archivedAt));

  const [totals, newRows, leadRows, returning, statuses, byService, sources] = await Promise.all([
    tx.select({ value: sql<number>`count(*)::int` }).from(contacts).where(active),
    tx.select({ value: sql<number>`count(*)::int` }).from(contacts).where(and(active, period)),
    tx.select({ stage: contacts.leadStatus, value: sql<number>`count(*)::int` }).from(contacts).where(active).groupBy(contacts.leadStatus),
    tx.select({ value: sql<number>`count(*)::int` }).from(contacts).where(and(active, sql`(select count(*) from "calls" as "an_calls" where "an_calls"."contact_id" = "contacts"."id" and "an_calls"."business_id" = ${businessId}) + (select count(*) from "appointments" as "an_appointments" where "an_appointments"."contact_id" = "contacts"."id" and "an_appointments"."business_id" = ${businessId}) >= 2`)),
    tx.select({ status: appointments.status, value: sql<number>`count(*)::int` }).from(appointments)
      .where(and(eq(appointments.businessId, businessId), gte(appointments.createdAt, from), lte(appointments.createdAt, to)))
      .groupBy(appointments.status),
    tx.select({ name: services.name, category: services.category, value: sql<number>`count(*)::int` }).from(appointments)
      .innerJoin(services, and(eq(services.id, appointments.serviceId), eq(services.businessId, businessId)))
      .where(and(eq(appointments.businessId, businessId), gte(appointments.createdAt, from), lte(appointments.createdAt, to)))
      .groupBy(services.name, services.category).orderBy(desc(sql`count(*)`)).limit(20),
    tx.select({ source: appointments.sourceChannel, value: sql<number>`count(*)::int` }).from(appointments)
      .where(and(eq(appointments.businessId, businessId), gte(appointments.createdAt, from), lte(appointments.createdAt, to)))
      .groupBy(appointments.sourceChannel),
  ]);
  const number = (rows: Array<{ value: number }>) => Number(rows[0]?.value ?? 0);
  return NextResponse.json({
    from: from.toISOString(),
    to: to.toISOString(),
    contacts: { total: number(totals), newInPeriod: number(newRows), returning: number(returning) },
    leadStages: leadRows.map((row) => ({ stage: row.stage ?? "unset", count: Number(row.value) })),
    appointmentsByStatus: statuses.map((row) => ({ status: row.status, count: Number(row.value) })),
    appointmentsByService: byService.map((row) => ({ name: row.name, category: row.category, count: Number(row.value) })),
    bookingSources: sources.map((row) => ({ source: row.source, count: Number(row.value) })),
  });
}));
