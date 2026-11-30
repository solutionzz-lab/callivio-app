import { NextResponse } from "next/server";

import { setAppointmentStatus, type ManualAppointmentStatus } from "@Callivio/domain";
import { jsonError } from "@/lib/api-helpers";
import { operatorRoute } from "@/lib/operator-request";

export const dynamic = "force-dynamic";

const statuses: readonly ManualAppointmentStatus[] = ["confirmed", "completed", "no_show"];

export const POST = operatorRoute<{ appointmentId: string }>(async ({ userId, businessId, body, domain }, { appointmentId }) => {
  const status = body.status as ManualAppointmentStatus;
  if (!statuses.includes(status)) return jsonError("Invalid appointment status.", 400, "invalid_status");
  const result = await setAppointmentStatus(domain, { userId, businessId, appointmentId, status });
  if (!result.ok) return jsonError(result.reason === "not_found" ? "Appointment not found." : "Invalid appointment transition.", result.reason === "not_found" ? 404 : 409, result.reason);
  return NextResponse.json({ ok: true });
});
