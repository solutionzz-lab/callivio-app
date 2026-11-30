import { createHash, randomBytes } from "node:crypto";
import { and, count, desc, eq, gte, inArray, isNull, lt, or, sql } from "drizzle-orm";

import {
  appointmentChangeVerifications,
  appointments,
  auditLogs,
  contacts,
  customerPayments,
  enqueueOutbox,
  paymentRefunds,
  paymentWebhookEvents,
  services,
  servicePaymentRequirements,
  withBusinessTransaction,
  type DatabaseTransaction,
} from "@Callivio/db";

import { AuthorizationError, hasMinimumRole, requireBusinessMembership } from "../authz";
import type { AuthzRole } from "@Callivio/contracts";
import { recordAuditEvent } from "./audit";
import type { DomainContext } from "./context";

export const CUSTOMER_PAYMENT_PERMISSIONS = [
  "customer_payments.view",
  "customer_payments.transactions.view",
  "customer_payments.settings.manage",
  "customer_payments.refunds.manage",
  "customer_payments.receipts.view",
  "customer_payments.reports.view",
  "customer_payments.export",
] as const;
export type CustomerPaymentPermission = (typeof CUSTOMER_PAYMENT_PERMISSIONS)[number];

const paymentPermissionMinimumRole: Record<CustomerPaymentPermission, AuthzRole> = {
  "customer_payments.view": "viewer",
  "customer_payments.transactions.view": "viewer",
  "customer_payments.settings.manage": "business_admin",
  "customer_payments.refunds.manage": "business_admin",
  "customer_payments.receipts.view": "viewer",
  "customer_payments.reports.view": "business_admin",
  "customer_payments.export": "business_admin",
};

export function requireCustomerPaymentPermission(role: AuthzRole, action: CustomerPaymentPermission): void {
  if (!hasMinimumRole(role, paymentPermissionMinimumRole[action])) throw new AuthorizationError();
}

export const PAYMENT_STATUSES = [
  "not_required", "pending", "requires_action", "processing",
  "authorized", "paid", "partially_paid", "failed", "canceled",
  "refund_pending", "partially_refunded", "refunded", "disputed",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_MODES = ["deposit", "full_payment", "balance", "optional"] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

export const REFUND_STATUSES = ["pending", "requires_action", "processing", "succeeded", "failed", "canceled"] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];

const PAYMENT_MINOR_UNIT_PRECISION = 2;

const PAYMENT_REFERENCE_PREFIX = "pay";
const REFUND_REFERENCE_PREFIX = "rfnd";

const PAYMENT_TOKEN_LENGTH = 32;
const REFUND_TOKEN_LENGTH = 32;

function paymentReferenceError(): Error {
  return Object.assign(new Error("Payment not found in this business."), { status: 404, code: "customer_payment_not_found" });
}

function refundReferenceError(): Error {
  return Object.assign(new Error("Refund not found in this business."), { status: 404, code: "customer_payment_refund_not_found" });
}

async function readPaymentInTransaction(
  tx: DatabaseTransaction,
  input: { businessId: string; id: string },
): Promise<typeof customerPayments.$inferSelect> {
  const [row] = await tx.select().from(customerPayments)
    .where(and(eq(customerPayments.id, input.id), eq(customerPayments.businessId, input.businessId))).limit(1);
  if (!row) throw paymentReferenceError();
  return row;
}

async function readRefundInTransaction(
  tx: DatabaseTransaction,
  input: { businessId: string; id: string },
): Promise<typeof paymentRefunds.$inferSelect> {
  const [row] = await tx.select().from(paymentRefunds)
    .where(and(eq(paymentRefunds.id, input.id), eq(paymentRefunds.businessId, input.businessId))).limit(1);
  if (!row) throw refundReferenceError();
  return row;
}

function normalizeCurrency(value: string | undefined): string {
  return (value ?? "usd").toLowerCase();
}

function minorUnits(amount: number): number {
  const rounded = Math.round(amount * Math.pow(10, PAYMENT_MINOR_UNIT_PRECISION));
  if (!Number.isFinite(rounded) || rounded < 0) throw Object.assign(new Error("Invalid amount."), { status: 400, code: "invalid_amount" });
  return rounded;
}

function newPaymentReference(): string {
  return `${PAYMENT_REFERENCE_PREFIX}_${randomBytes(12).toString("hex")}`;
}

function newRefundReference(): string {
  return `${REFUND_REFERENCE_PREFIX}_${randomBytes(12).toString("hex")}`;
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function newToken(): string {
  return randomBytes(PAYMENT_TOKEN_LENGTH).toString("hex");
}

/**
 * Validates and normalizes a payment mode + deposit configuration.
 * Returns the normalized configuration or throws.
 */
function validatePaymentConfig(input: {
  paymentRequired?: boolean;
  paymentMode?: PaymentMode;
  depositAmountMinor?: number | null;
  depositPercent?: number | null;
  depositRefundable?: boolean;
}): {
  paymentRequired: boolean;
  paymentMode: PaymentMode;
  depositAmountMinor: number | null;
  depositPercent: number | null;
  depositRefundable: boolean;
} {
  const paymentRequired = input.paymentRequired ?? false;
  const paymentMode = input.paymentMode ?? "optional";
  if (!PAYMENT_MODES.includes(paymentMode as PaymentMode)) {
    throw Object.assign(new Error("Invalid payment mode."), { status: 400, code: "invalid_payment_mode" });
  }
  const mode = paymentMode as PaymentMode;
  let depositAmountMinor: number | null = null;
  let depositPercent: number | null = null;
  if (input.depositAmountMinor !== undefined && input.depositAmountMinor !== null) {
    depositAmountMinor = minorUnits(input.depositAmountMinor);
    if (depositAmountMinor < 0) throw Object.assign(new Error("Deposit amount cannot be negative."), { status: 400, code: "invalid_deposit_amount" });
  }
  if (input.depositPercent !== undefined && input.depositPercent !== null) {
    if (!Number.isInteger(input.depositPercent) || input.depositPercent < 1 || input.depositPercent > 100) {
      throw Object.assign(new Error("Deposit percent must be between 1 and 100."), { status: 400, code: "invalid_deposit_percent" });
    }
    depositPercent = input.depositPercent;
  }
  if (depositAmountMinor !== null && depositPercent !== null) {
    throw Object.assign(new Error("Specify either deposit amount or percent, not both."), { status: 400, code: "conflicting_deposit_config" });
  }
  const depositRefundable = input.depositRefundable ?? true;
  return {
    paymentRequired,
    paymentMode: mode as PaymentMode,
    depositAmountMinor,
    depositPercent,
    depositRefundable,
  };
}

/**
 * Creates or updates the payment requirements for a service.
 */
export async function saveServicePaymentRequirements(
  context: DomainContext,
  input: {
    userId: string;
    businessId: string;
    serviceId: string;
    paymentRequired?: boolean;
    paymentMode?: PaymentMode;
    depositAmountMinor?: number | null;
    depositPercent?: number | null;
    depositRefundable?: boolean;
  },
): Promise<typeof servicePaymentRequirements.$inferSelect> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId });
    requireCustomerPaymentPermission(role, "customer_payments.settings.manage");
    // Verify the service belongs to this business.
    const [service] = await tx.select({ id: services.id }).from(services)
      .where(and(eq(services.id, input.serviceId), eq(services.businessId, input.businessId))).limit(1);
    if (!service) throw Object.assign(new Error("Service not found in this business."), { status: 404, code: "service_not_found" });
    const config = validatePaymentConfig(input);
    const [existing] = await tx.select().from(servicePaymentRequirements)
      .where(and(eq(servicePaymentRequirements.businessId, input.businessId), eq(servicePaymentRequirements.serviceId, input.serviceId))).limit(1);
    if (existing) {
      const [updated] = await tx.update(servicePaymentRequirements).set({
        paymentRequired: config.paymentRequired,
        paymentMode: config.paymentMode,
        depositAmountMinor: config.depositAmountMinor,
        depositPercent: config.depositPercent,
        depositRefundable: config.depositRefundable,
        updatedAt: new Date(),
      }).where(eq(servicePaymentRequirements.id, existing.id)).returning();
      if (!updated) throw Object.assign(new Error("Could not save payment requirements."), { status: 500, code: "payment_requirements_save_failed" });
      await tx.insert(auditLogs).values({
        businessId: input.businessId, actorUserId: input.userId,
        eventType: "customer_payment.service_requirements.updated",
        entityType: "service_payment_requirements", entityId: existing.id,
        payload: { serviceId: input.serviceId, paymentMode: config.paymentMode },
      });
      return updated;
    }
    const [created] = await tx.insert(servicePaymentRequirements).values({
      businessId: input.businessId, serviceId: input.serviceId,
      paymentRequired: config.paymentRequired,
      paymentMode: config.paymentMode,
      depositAmountMinor: config.depositAmountMinor,
      depositPercent: config.depositPercent,
      depositRefundable: config.depositRefundable,
    }).returning();
    if (!created) throw Object.assign(new Error("Could not save payment requirements."), { status: 500, code: "payment_requirements_save_failed" });
    await tx.insert(auditLogs).values({
      businessId: input.businessId, actorUserId: input.userId,
      eventType: "customer_payment.service_requirements.created",
      entityType: "service_payment_requirements", entityId: created.id,
      payload: { serviceId: input.serviceId, paymentMode: config.paymentMode },
    });
    return created;
  });
}

/**
 * Lists payment requirements for all services of a business.
 */
export async function listServicePaymentRequirements(
  context: DomainContext,
  input: { userId: string; businessId: string },
): Promise<typeof servicePaymentRequirements.$inferSelect[]> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, input);
    requireCustomerPaymentPermission(role, "customer_payments.settings.manage");
    return await tx.select().from(servicePaymentRequirements)
      .where(eq(servicePaymentRequirements.businessId, input.businessId))
      .orderBy(servicePaymentRequirements.createdAt);
  });
}

/**
 * Creates a payment intent for an appointment. Returns a client-facing
 * payment reference and the amount due. Does not charge the customer;
 * the provider checkout is created client-side after this call.
 */
export async function createPaymentIntent(
  context: DomainContext,
  input: {
    userId: string;
    businessId: string;
    appointmentId: string;
    contactId: string;
    amountMinor: number;
    currency?: string;
    paymentMode?: PaymentMode;
    idempotencyKey: string;
  },
): Promise<{ id: string; paymentReference: string; amountMinor: number; currency: string; status: string; clientSecret: string }> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId });
    requireCustomerPaymentPermission(role, "customer_payments.transactions.view");
    // Verify appointment belongs to this business.
    const [appointment] = await tx.select().from(appointments)
      .where(and(eq(appointments.id, input.appointmentId), eq(appointments.businessId, input.businessId))).limit(1);
    if (!appointment) throw Object.assign(new Error("Appointment not found in this business."), { status: 404, code: "appointment_not_found" });
    // Verify contact belongs to this business.
    const [contact] = await tx.select().from(contacts)
      .where(and(eq(contacts.id, input.contactId), eq(contacts.businessId, input.businessId))).limit(1);
    if (!contact) throw Object.assign(new Error("Contact not found in this business."), { status: 404, code: "contact_not_found" });
    const amount = minorUnits(input.amountMinor);
    const currency = normalizeCurrency(input.currency);
    const paymentMode = input.paymentMode ?? "full_payment";
    if (!PAYMENT_MODES.includes(paymentMode)) throw Object.assign(new Error("Invalid payment mode."), { status: 400, code: "invalid_payment_mode" });
    // Idempotency: if a payment with this key already exists, return it.
    const [existing] = await tx.select().from(customerPayments)
      .where(and(eq(customerPayments.businessId, input.businessId), eq(customerPayments.idempotencyKey, input.idempotencyKey))).limit(1);
    if (existing) {
      return {
        id: existing.id, paymentReference: existing.paymentReference,
        amountMinor: existing.amountMinor, currency: existing.currency,
        status: existing.status, clientSecret: hashToken(existing.idempotencyKey),
      };
    }
    const paymentReference = newPaymentReference();
    const clientSecret = `pay_${newToken()}`;
    const [created] = await tx.insert(customerPayments).values({
      businessId: input.businessId,
      appointmentId: input.appointmentId,
      contactId: input.contactId,
      paymentReference,
      provider: "stripe",
      amountMinor: amount,
      currency,
      status: "pending",
      paymentMode,
      idempotencyKey: input.idempotencyKey,
      createdAt: new Date(),
      lastSyncedAt: new Date(),
    }).returning();
    if (!created) throw Object.assign(new Error("Could not create payment intent."), { status: 500, code: "payment_intent_create_failed" });
    await tx.insert(auditLogs).values({
      businessId: input.businessId, actorUserId: input.userId,
      eventType: "customer_payment.intent.created",
      entityType: "customer_payment", entityId: created.id,
      payload: { appointmentId: input.appointmentId, amountMinor: amount, currency, paymentMode },
    });
    await enqueueOutbox(tx, {
      topic: "realtime.publish",
      businessId: input.businessId,
      aggregateType: "customer_payment",
      aggregateId: created.id,
      dedupeKey: `customer-payment:${created.id}:created`,
      payload: { type: "customer_payment.created", entityId: created.id, appointmentId: input.appointmentId },
    });
    return {
      id: created.id, paymentReference: created.paymentReference,
      amountMinor: created.amountMinor, currency: created.currency,
      status: created.status, clientSecret: hashToken(input.idempotencyKey),
    };
  });
}

/**
 * Confirms a payment after provider success. Verified server-side only;
 * the client's payment-success callback is never trusted.
 */
export async function confirmPayment(
  context: DomainContext,
  input: { userId: string; businessId: string; id: string; providerTransactionId: string; amountMinor?: number },
): Promise<typeof customerPayments.$inferSelect> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId });
    requireCustomerPaymentPermission(role, "customer_payments.transactions.view");
    const payment = await readPaymentInTransaction(tx, { businessId: input.businessId, id: input.id });
    if (payment.status === "paid") return payment;
    if (payment.status === "canceled" || payment.status === "refunded") {
      throw Object.assign(new Error("This payment cannot be confirmed."), { status: 409, code: "payment_terminal_state" });
    }
    const amount = input.amountMinor !== undefined ? minorUnits(input.amountMinor) : payment.amountMinor;
    if (amount !== payment.amountMinor) {
      throw Object.assign(new Error("Payment amount does not match the intent."), { status: 409, code: "payment_amount_mismatch" });
    }
    const [updated] = await tx.update(customerPayments).set({
      status: "paid",
      providerTransactionId: input.providerTransactionId,
      confirmedAt: new Date(),
      lastSyncedAt: new Date(),
    }).where(and(eq(customerPayments.id, input.id), eq(customerPayments.businessId, input.businessId))).returning();
    if (!updated) throw paymentReferenceError();
    await tx.insert(auditLogs).values({
      businessId: input.businessId, actorUserId: input.userId,
      eventType: "customer_payment.confirmed",
      entityType: "customer_payment", entityId: payment.id,
      payload: { appointmentId: payment.appointmentId, amountMinor: payment.amountMinor, providerTransactionId: input.providerTransactionId },
    });
    await enqueueOutbox(tx, {
      topic: "realtime.publish",
      businessId: input.businessId,
      aggregateType: "customer_payment",
      aggregateId: payment.id,
      dedupeKey: `customer-payment:${payment.id}:confirmed`,
      payload: { type: "customer_payment.confirmed", entityId: payment.id, appointmentId: payment.appointmentId },
    });
    return updated;
  });
}

/**
 * Records a provider webhook event for a customer payment. Idempotent by
 * (business, provider, providerEventId).
 */
export async function recordPaymentWebhookEvent(
  context: DomainContext,
  input: { businessId: string; provider: string; eventType: string; providerEventId: string; paymentId?: string | null; payload: Record<string, unknown> },
): Promise<{ id: string; processed: boolean }> {
  return await withBusinessTransaction(context.db, { businessId: input.businessId, actorType: "worker" }, async (tx) => {
    const [existing] = await tx.select().from(paymentWebhookEvents)
      .where(and(
        eq(paymentWebhookEvents.businessId, input.businessId),
        eq(paymentWebhookEvents.provider, input.provider),
        eq(paymentWebhookEvents.providerEventId, input.providerEventId),
      )).limit(1);
    if (existing) return { id: existing.id, processed: existing.status === "processed" };
    const [created] = await tx.insert(paymentWebhookEvents).values({
      businessId: input.businessId,
      provider: input.provider,
      eventType: input.eventType,
      providerEventId: input.providerEventId,
      paymentId: input.paymentId ?? null,
      status: "pending",
      payload: input.payload,
    }).returning();
    if (!created) throw Object.assign(new Error("Could not record webhook event."), { status: 500, code: "webhook_event_create_failed" });
    return { id: created.id, processed: false };
  });
}

/**
 * Marks a webhook event as processed or failed.
 */
export async function markWebhookEventProcessed(
  context: DomainContext,
  input: { userId: string; businessId: string; id: string; status: "processed" | "failed"; error?: string | null },
): Promise<{ id: string; status: string }> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId });
    requireCustomerPaymentPermission(role, "customer_payments.transactions.view");
    const [row] = await tx.select().from(paymentWebhookEvents)
      .where(and(eq(paymentWebhookEvents.id, input.id), eq(paymentWebhookEvents.businessId, input.businessId))).limit(1);
    if (!row) throw Object.assign(new Error("Webhook event not found."), { status: 404, code: "webhook_event_not_found" });
    const [updated] = await tx.update(paymentWebhookEvents).set({
      status: input.status,
      error: input.error ?? null,
      processedAt: input.status === "processed" ? new Date() : null,
    }).where(eq(paymentWebhookEvents.id, input.id)).returning();
    if (!updated) throw Object.assign(new Error("Could not update webhook event."), { status: 500, code: "webhook_event_update_failed" });
    return { id: updated.id, status: updated.status };
  });
}

/**
 * Lists customer payments for a business with filters.
 */
export type PaymentListItem = {
  id: string;
  paymentReference: string;
  appointmentId: string | null;
  contactId: string | null;
  contactName: string | null;
  contactPhone: string | null;
  provider: string;
  amountMinor: number;
  currency: string;
  status: string;
  paymentMode: string;
  refundedAmountMinor: number;
  createdAt: string;
  confirmedAt: string | null;
};

export async function listCustomerPayments(
  context: DomainContext,
  input: {
    userId: string;
    businessId: string;
    status?: string;
    from?: Date;
    to?: Date;
    serviceId?: string;
    limit?: number;
    cursor?: string;
  },
): Promise<{ items: PaymentListItem[]; nextCursor: string | null }> {
  const limit = Math.min(Math.max(Math.trunc(input.limit ?? 50), 1), 100);
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, input);
    requireCustomerPaymentPermission(role, "customer_payments.transactions.view");
    const conditions = [eq(customerPayments.businessId, input.businessId)];
    if (input.status) conditions.push(eq(customerPayments.status, input.status));
    if (input.from) conditions.push(gte(customerPayments.createdAt, input.from));
    if (input.to) conditions.push(lt(customerPayments.createdAt, input.to));
    if (input.cursor) conditions.push(lt(customerPayments.createdAt, new Date(input.cursor)));
    const rows = await tx.select({
      id: customerPayments.id,
      paymentReference: customerPayments.paymentReference,
      appointmentId: customerPayments.appointmentId,
      contactId: customerPayments.contactId,
      contactName: contacts.name,
      contactPhone: contacts.phone,
      provider: customerPayments.provider,
      amountMinor: customerPayments.amountMinor,
      currency: customerPayments.currency,
      status: customerPayments.status,
      paymentMode: customerPayments.paymentMode,
      refundedAmountMinor: customerPayments.refundedAmountMinor,
      createdAt: customerPayments.createdAt,
      confirmedAt: customerPayments.confirmedAt,
    }).from(customerPayments)
      .leftJoin(contacts, eq(customerPayments.contactId, contacts.id))
      .where(and(...conditions.filter(Boolean)))
      .orderBy(desc(customerPayments.createdAt))
      .limit(limit + 1);
    const page = rows.slice(0, limit);
    return {
      items: page.map((row) => ({
        ...row,
        createdAt: row.createdAt.toISOString(),
        confirmedAt: row.confirmedAt?.toISOString() ?? null,
      })),
      nextCursor: rows.length > limit && page.at(-1) ? page.at(-1)!.createdAt.toISOString() : null,
    };
  });
}

/**
 * Refunds a customer payment. Validates the refundable amount.
 */
export async function refundPayment(
  context: DomainContext,
  input: {
    userId: string;
    businessId: string;
    paymentId: string;
    amountMinor: number;
    reason: string;
    internalReason?: string | null;
    idempotencyKey: string;
  },
): Promise<{ id: string; refundReference: string; amountMinor: number; status: string }> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, { userId: input.userId, businessId: input.businessId });
    requireCustomerPaymentPermission(role, "customer_payments.refunds.manage");
    const payment = await readPaymentInTransaction(tx, { businessId: input.businessId, id: input.paymentId });
    if (payment.status !== "paid" && payment.status !== "partially_paid") {
      throw Object.assign(new Error("This payment cannot be refunded."), { status: 409, code: "payment_not_refundable" });
    }
    const amount = minorUnits(input.amountMinor);
    const alreadyRefunded = payment.refundedAmountMinor ?? 0;
    if (alreadyRefunded + amount > payment.amountMinor) {
      throw Object.assign(new Error("Refund amount exceeds the payable amount."), { status: 409, code: "refund_exceeds_payable" });
    }
    // Idempotency: same key returns existing refund.
    const [existing] = await tx.select().from(paymentRefunds)
      .where(and(eq(paymentRefunds.businessId, input.businessId), eq(paymentRefunds.idempotencyKey, input.idempotencyKey))).limit(1);
    if (existing) {
      return { id: existing.id, refundReference: existing.refundReference, amountMinor: existing.amountMinor, status: existing.status };
    }
    const refundReference = newRefundReference();
    const [created] = await tx.insert(paymentRefunds).values({
      businessId: input.businessId,
      paymentId: input.paymentId,
      appointmentId: payment.appointmentId,
      refundReference,
      amountMinor: amount,
      currency: payment.currency,
      status: "pending",
      reason: input.reason,
      internalReason: input.internalReason ?? null,
      idempotencyKey: input.idempotencyKey,
      createdAt: new Date(),
    }).returning();
    if (!created) throw Object.assign(new Error("Could not create refund."), { status: 500, code: "refund_create_failed" });
    await tx.insert(auditLogs).values({
      businessId: input.businessId, actorUserId: input.userId,
      eventType: "customer_payment.refund.created",
      entityType: "payment_refund", entityId: created.id,
      payload: { paymentId: input.paymentId, amountMinor: amount, currency: payment.currency, reason: input.reason },
    });
    await enqueueOutbox(tx, {
      topic: "realtime.publish",
      businessId: input.businessId,
      aggregateType: "customer_payment",
      aggregateId: input.paymentId,
      dedupeKey: `customer-payment:${input.paymentId}:refund:${created.id}`,
      payload: { type: "customer_payment.refund.created", entityId: created.id, paymentId: input.paymentId },
    });
    return { id: created.id, refundReference: created.refundReference, amountMinor: created.amountMinor, status: created.status };
  });
}

/**
 * Gets payment analytics for a business.
 */
export type PaymentAnalytics = {
  grossVolumeMinor: number;
  refundVolumeMinor: number;
  netCollectedMinor: number;
  paymentCount: number;
  refundCount: number;
  failureCount: number;
  byStatus: Record<string, number>;
  byCurrency: Record<string, number>;
};

export async function getPaymentAnalytics(
  context: DomainContext,
  input: { userId: string; businessId: string; from: Date; to: Date },
): Promise<PaymentAnalytics> {
  return await withBusinessTransaction(context.db, { userId: input.userId, businessId: input.businessId, actorType: "operator" }, async (tx) => {
    const { role } = await requireBusinessMembership(tx, input);
    requireCustomerPaymentPermission(role, "customer_payments.reports.view");
    const rows = await tx.select({
      id: customerPayments.id,
      status: customerPayments.status,
      amountMinor: customerPayments.amountMinor,
      currency: customerPayments.currency,
      refundedAmountMinor: customerPayments.refundedAmountMinor,
      createdAt: customerPayments.createdAt,
    }).from(customerPayments).where(and(
      eq(customerPayments.businessId, input.businessId),
      gte(customerPayments.createdAt, input.from),
      lt(customerPayments.createdAt, input.to),
    ));
    let gross = 0, refunded = 0, paymentCount = 0, refundCount = 0, failureCount = 0;
    const byStatus: Record<string, number> = {};
    const byCurrency: Record<string, number> = {};
    for (const row of rows) {
      paymentCount += 1;
      byStatus[row.status] = (byStatus[row.status] ?? 0) + 1;
      byCurrency[row.currency] = (byCurrency[row.currency] ?? 0) + 1;
      if (row.status === "paid" || row.status === "partially_paid") {
        gross += row.amountMinor;
        refunded += row.refundedAmountMinor ?? 0;
      }
      if (row.status === "failed") failureCount += 1;
      if (row.refundedAmountMinor ?? 0 > 0) refundCount += 1;
    }
    return {
      grossVolumeMinor: gross,
      refundVolumeMinor: refunded,
      netCollectedMinor: gross - refunded,
      paymentCount,
      refundCount,
      failureCount,
      byStatus,
      byCurrency,
    };
  });
}
