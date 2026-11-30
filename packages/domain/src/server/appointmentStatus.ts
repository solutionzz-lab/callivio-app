import { and, eq } from "drizzle-orm";

import { appointments, auditLogs, enqueueOutbox, withBusinessTransaction, type DatabaseTransaction } from "@Callivio/db";

import { requireBusinessMembership } from "../authz";
import type { DomainContext } from "./context";

/** Manual lifecycle transitions an operator can apply from the dashboard. */
export type ManualAppointmentStatus = "confirmed" | "completed" | "no_show";

const ALLOWED: Record<ManualAppointmentStatus, readonly string[]> = {
  confirmed: ["pending", "syncing"],
  completed: ["confirmed"],
  no_show: ["confirmed"],
};

/**
 * Applies a validated status transition. The current status is checked inside
 * the tenant transaction, so two operators cannot race an invalid transition.
 * Cancelled and already-final appointments are never changed by this path.
 */
export async function setAppointmentStatus(
  context: DomainContext,
  input: { userId: string; businessId: string; appointmentId: string; status: ManualAppointmentStatus },
): Promise<{ ok: true } | { ok: false; reason: "not_found" | "invalid_transition" }> {
  if (!ALLOWED[input.status]) throw Object.assign(new Error("status is invalid."), { status: 400, code: "invalid_status" });
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId, minimumRole: "scheduler" });
    const [row] = await tx.select({ id: appointments.id, status: appointments.status, revision: appointments.revision }).from(appointments)
      .where(and(eq(appointments.businessId, input.businessId), eq(appointments.id, input.appointmentId))).limit(1);
    if (!row) return { ok: false, reason: "not_found" } as const;
    if (!ALLOWED[input.status]!.includes(row.status)) return { ok: false, reason: "invalid_transition" } as const;
    const revision = row.revision + 1;
    await tx.update(appointments).set({ status: input.status, revision, updatedAt: new Date() })
      .where(and(eq(appointments.businessId, input.businessId), eq(appointments.id, input.appointmentId), eq(appointments.revision, row.revision)));
    await tx.insert(auditLogs).values({ businessId: input.businessId, actorUserId: input.userId, eventType: `appointment_change.${input.status}`, entityType: "appointment", entityId: input.appointmentId, payload: { from: row.status, to: input.status, source: "operator" } });
    await enqueueOutbox(tx, { topic: "realtime.publish", businessId: input.businessId, aggregateType: "appointment", aggregateId: input.appointmentId, dedupeKey: `appointment:${input.appointmentId}:status:${revision}`, payload: { type: "appointment.updated", entityId: input.appointmentId, revision } });
    return { ok: true } as const;
  });
}
