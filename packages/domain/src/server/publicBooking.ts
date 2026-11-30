import { createHash, randomBytes } from "node:crypto";
import { and, eq, gte, isNull, lt } from "drizzle-orm";
import { appointments, auditLogs, businesses, bookingEvents, bookingPages, publicBookingTokens, services, staff, staffServiceAssignments, withBusinessTransaction, type DatabaseTransaction } from "@Callivio/db";
import type { AuthzRole } from "@Callivio/contracts";
import { AuthorizationError, hasMinimumRole, requireBusinessMembership } from "../authz";
import { bookAppointment, cancelAppointmentInTransaction, findOpeningsInTransaction, rescheduleAppointmentInTransaction } from "./booking";
import type { DomainContext } from "./context";

export const BOOKING_PERMISSIONS = ["booking_page.view","booking_page.configure","booking_page.publish","booking_page.analytics.view","public_bookings.view","public_bookings.manage","public_bookings.cancel","public_bookings.reschedule","public_bookings.export"] as const;
export type BookingPermission = (typeof BOOKING_PERMISSIONS)[number];
const minRole: Record<BookingPermission, AuthzRole> = { "booking_page.view":"viewer","booking_page.configure":"business_admin","booking_page.publish":"business_owner","booking_page.analytics.view":"business_admin","public_bookings.view":"scheduler","public_bookings.manage":"scheduler","public_bookings.cancel":"scheduler","public_bookings.reschedule":"scheduler","public_bookings.export":"business_admin" };
export function requireBookingPermission(role: AuthzRole, action: BookingPermission) { if (!hasMinimumRole(role, minRole[action])) throw new AuthorizationError(); }
const TTL = 30*24*60*60*1000;
export function hashBookingToken(token: string) { return createHash("sha256").update(token).digest("hex"); }
const token = () => randomBytes(24).toString("base64url");
const badToken = () => Object.assign(new Error("This booking link is not valid."), { status: 404, code: "booking_token_invalid" });

export type BookingPage = typeof bookingPages.$inferSelect;
export async function getBookingPageInTransaction(tx: DatabaseTransaction, businessId: string): Promise<BookingPage> {
  const [existing] = await tx.select().from(bookingPages).where(eq(bookingPages.businessId, businessId)).limit(1);
  if (existing) return existing;
  const [created] = await tx.insert(bookingPages).values({ businessId, enabled: false }).returning();
  if (!created) throw Object.assign(new Error("Could not create booking page."), { status: 500, code: "booking_page_create_failed" });
  return created;
}
export async function getBookingPage(context: DomainContext, input: { userId: string; businessId: string }) {
  return await withBusinessTransaction(context.db, { ...input, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, input);
    requireBookingPermission(role, "booking_page.view");
    return await getBookingPageInTransaction(tx, input.businessId);
  });
}
export async function saveBookingPage(context: DomainContext, input: Record<string, unknown> & { userId: string; businessId: string }) {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId });
    requireBookingPermission(role, input.enabled === true ? "booking_page.publish" : "booking_page.configure");
    const current = await getBookingPageInTransaction(tx, input.businessId);
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    for (const [key, value] of Object.entries(input)) if (!["userId","businessId"].includes(key)) updates[key] = value;
    const [updated] = await tx.update(bookingPages).set(updates).where(eq(bookingPages.id, current.id)).returning();
    if (!updated) throw Object.assign(new Error("Could not save booking page."), { status: 500, code: "booking_page_save_failed" });
    await tx.insert(auditLogs).values({ businessId: input.businessId, actorUserId: input.userId, eventType: "booking_page.updated", entityType: "booking_page", entityId: current.id, payload: { enabled: updated.enabled } });
    return updated;
  });
}
export async function getPublicBookingPage(context: DomainContext, slug: string) {
  return await withBusinessTransaction(context.db, { actorType: "system", businessId: undefined as never }, async (tx) => {
    const [business] = await tx.select().from(businesses).where(eq(businesses.slug, slug)).limit(1);
    if (!business) return null;
    const page = await getBookingPageInTransaction(tx, business.id);
    if (!page.enabled) return null;
    const bookable = await tx.select().from(services).where(and(eq(services.businessId, business.id), eq(services.active, true), isNull(services.deletedAt))).limit(100);
    return { business: { name: page.publicName ?? business.name, description: page.publicDescription ?? business.summary ?? null, timezone: business.timezone, phone: page.phone, email: page.email, address: page.address, websiteUrl: page.websiteUrl }, appearance: { welcomeHeading: page.welcomeHeading, introText: page.introText, primaryColor: page.primaryColor, accentColor: page.accentColor, showLogo: page.showLogo }, policies: { advanceDays: page.advanceDays, minimumNoticeMinutes: page.minimumNoticeMinutes, cancellationHours: page.cancellationHours, reschedulingHours: page.reschedulingHours }, fields: { requireEmail: page.requireEmail, requirePhone: page.requirePhone, requireNotes: page.requireNotes }, services: bookable, staff: [] };
  });
}
export async function getPublicOpenings(context: DomainContext, input: { slug: string; serviceId: string; dates: string[]; staffId?: string }) {
  return await withBusinessTransaction(context.db, { actorType: "system", businessId: undefined as never }, async (tx) => {
    const [business] = await tx.select().from(businesses).where(eq(businesses.slug, input.slug)).limit(1);
    if (!business) return null;
    const page = await getBookingPageInTransaction(tx, business.id);
    if (!page.enabled) return null;
    return await findOpeningsInTransaction(tx, { businessId: business.id, serviceId: input.serviceId, dates: input.dates.slice(0,31), ...(input.staffId ? { staffId: input.staffId } : {}), limit: 60, spread: true });
  });
}
export async function createPublicBooking(context: DomainContext, input: { slug: string; serviceId: string; startsAt: string; contactName: string; contactPhone: string; contactEmail?: string|null; notes?: string|null; staffId?: string|null; idempotencyKey: string }) {
  return await withBusinessTransaction(context.db, { actorType: "system", businessId: undefined as never }, async (tx) => {
    const [business] = await tx.select().from(businesses).where(eq(businesses.slug, input.slug)).limit(1);
    if (!business) throw badToken();
    const page = await getBookingPageInTransaction(tx, business.id);
    if (!page.enabled) throw Object.assign(new Error("Online booking is not available."), { status: 403, code: "booking_disabled" });
    const starting = new Date(input.startsAt);
    if (!Number.isFinite(starting.getTime())) throw Object.assign(new Error("Invalid appointment time."), { status: 400, code: "invalid_starts_at" });
    if (starting.getTime() < Date.now() + page.minimumNoticeMinutes * 60000) throw Object.assign(new Error("That time needs more notice."), { status: 409, code: "insufficient_notice" });
    if (starting.getTime() > Date.now() + page.advanceDays * 86400000) throw Object.assign(new Error("That time is outside the booking window."), { status: 409, code: "outside_booking_window" });
    const result = await bookAppointment(context, { businessId: business.id, serviceId: input.serviceId, startsAt: starting.toISOString(), timezone: business.timezone, contactPhone: input.contactPhone, contactName: input.contactName, sourceChannel: "public_booking_page", ...(input.staffId ? { preferredStaffId: input.staffId } : {}), ...(input.notes ? { notes: input.notes } : {}), apiAudit: { actorUserId: null, payload: { origin: "public_booking_portal", slug: input.slug, idempotencyKey: input.idempotencyKey } } });
    const confirmation = token(); const manage = token();
    await tx.insert(publicBookingTokens).values([
      { businessId: business.id, appointmentId: result.appointmentId, tokenHash: hashBookingToken(confirmation), kind: "confirmation", expiresAt: new Date(Date.now()+TTL) },
      { businessId: business.id, appointmentId: result.appointmentId, tokenHash: hashBookingToken(manage), kind: "manage", expiresAt: new Date(Date.now()+TTL) },
    ]);
    await tx.insert(bookingEvents).values({ businessId: business.id, appointmentId: result.appointmentId, eventType: "booking_completed", source: "public_booking_page" });
    return { ...result, confirmationToken: confirmation, manageToken: manage, businessId: business.id };
  });
}
export async function getBookingByToken(context: DomainContext, value: string, kind: "confirmation" | "manage" = "confirmation") {
  return await withBusinessTransaction(context.db, { actorType: "system", businessId: undefined as never }, async (tx) => {
    const [row] = await tx.select().from(publicBookingTokens).where(and(eq(publicBookingTokens.tokenHash, hashBookingToken(value)), eq(publicBookingTokens.kind, kind))).limit(1);
    if (!row || row.expiresAt < new Date()) throw badToken();
    const [appointment] = await tx.select().from(appointments).where(and(eq(appointments.id, row.appointmentId), eq(appointments.businessId, row.businessId))).limit(1);
    if (!appointment) throw badToken();
    const [business] = await tx.select().from(businesses).where(eq(businesses.id, row.businessId)).limit(1);
    const [service] = await tx.select().from(services).where(eq(services.id, appointment.serviceId)).limit(1);
    const [page] = await tx.select().from(bookingPages).where(eq(bookingPages.businessId, row.businessId)).limit(1);
    return { reference: value, business, appointment, service, policies: { cancellationHours: page?.cancellationHours ?? 24, reschedulingHours: page?.reschedulingHours ?? 24 } };
  });
}
const audit = { actorUserId: null, payload: { origin: "public_booking_portal" } };
export async function cancelPublicBooking(context: DomainContext, input: { token: string }) {
  return await withBusinessTransaction(context.db, { actorType: "system", businessId: undefined as never }, async (tx) => {
    const [row] = await tx.select().from(publicBookingTokens).where(and(eq(publicBookingTokens.tokenHash, hashBookingToken(input.token)), eq(publicBookingTokens.kind, "manage"))).limit(1);
    if (!row || row.expiresAt < new Date()) throw badToken();
    const [page] = await tx.select().from(bookingPages).where(eq(bookingPages.businessId, row.businessId)).limit(1);
    const [appointment] = await tx.select().from(appointments).where(eq(appointments.id, row.appointmentId)).limit(1);
    if (!appointment) throw badToken();
    if (appointment.startsAt.getTime() < Date.now() + (page?.cancellationHours ?? 24) * 3600000) throw Object.assign(new Error("The cancellation window has passed."), { status: 409, code: "cancellation_window_closed" });
    const result = await cancelAppointmentInTransaction(tx, { businessId: row.businessId, appointmentId: row.appointmentId, change: { source: "api", audit } });
    if (result !== "cancelled") throw Object.assign(new Error("This appointment is already cancelled."), { status: 409, code: "already_cancelled" });
    await tx.insert(bookingEvents).values({ businessId: row.businessId, appointmentId: row.appointmentId, eventType: "cancelled", source: "public_booking_page" });
    return { id: row.appointmentId, status: "canceled" };
  });
}
export async function reschedulePublicBooking(context: DomainContext, input: { token: string; startsAt: string }) {
  return await withBusinessTransaction(context.db, { actorType: "system", businessId: undefined as never }, async (tx) => {
    const [row] = await tx.select().from(publicBookingTokens).where(and(eq(publicBookingTokens.tokenHash, hashBookingToken(input.token)), eq(publicBookingTokens.kind, "manage"))).limit(1);
    if (!row || row.expiresAt < new Date()) throw badToken();
    const starting = new Date(input.startsAt);
    if (!Number.isFinite(starting.getTime())) throw Object.assign(new Error("Invalid appointment time."), { status: 400, code: "invalid_starts_at" });
    const [page] = await tx.select().from(bookingPages).where(eq(bookingPages.businessId, row.businessId)).limit(1);
    if (starting.getTime() < Date.now() + (page?.reschedulingHours ?? 24) * 3600000) throw Object.assign(new Error("That time is too soon to reschedule."), { status: 409, code: "reschedule_window_closed" });
    const moved = await rescheduleAppointmentInTransaction(tx, { businessId: row.businessId, appointmentId: row.appointmentId, startsAt: starting.toISOString(), change: { source: "api", audit } });
    if (!moved) throw Object.assign(new Error("This appointment cannot be rescheduled."), { status: 409, code: "reschedule_failed" });
    await tx.insert(bookingEvents).values({ businessId: row.businessId, appointmentId: row.appointmentId, eventType: "rescheduled", source: "public_booking_page" });
    return { id: row.appointmentId, startsAt: moved.startsAt.toISOString() };
  });
}
export async function getBookingAnalytics(context: DomainContext, input: { userId: string; businessId: string; from: Date; to: Date }) {
  return await withBusinessTransaction(context.db, { ...input, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, input);
    requireBookingPermission(role, "booking_page.analytics.view");
    const rows = await tx.select().from(bookingEvents).where(and(eq(bookingEvents.businessId, input.businessId), gte(bookingEvents.createdAt, input.from), lt(bookingEvents.createdAt, input.to)));
    const byType: Record<string, number> = {}; const bySource: Record<string, number> = {};
    for (const row of rows) { byType[row.eventType] = (byType[row.eventType] ?? 0) + 1; bySource[row.source] = (bySource[row.source] ?? 0) + 1; }
    return { completed: byType.booking_completed ?? 0, failed: byType.booking_failed ?? 0, cancellations: byType.cancelled ?? 0, rescheduled: byType.rescheduled ?? 0, bySource };
  });
}
