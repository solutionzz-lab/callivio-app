import { and, desc, eq } from "drizzle-orm";

import { onboardingNumberClaimEvents, phoneNumbers, withBusinessTransaction } from "@Callivio/db";

import { requireBusinessMembership } from "../authz";
import { callForwardingStatusInTransaction } from "./callForwarding";
import type { DomainContext } from "./context";

export type ForwardingState = "connected" | "awaiting_forwarding" | "verification_pending" | "disconnected" | "unavailable";

/**
 * Real forwarding status for one of the business's numbers. Detection comes
 * from provider call data; the owner's manual confirmation never becomes
 * "connected" on its own.
 */
export async function getNumberForwardingStatus(
  context: DomainContext,
  input: { userId: string; businessId: string; phoneNumberId: string },
): Promise<{ status: ForwardingState; detected: boolean; confirmed: boolean; forwardedFrom: string | null; note: string | null } | null> {
  return await withBusinessTransaction(context.db, { ...input, actorType: "operator" }, async (tx) => {
    await requireBusinessMembership(tx, input);
    const [number] = await tx.select({ id: phoneNumbers.id, status: phoneNumbers.status, reclaimScheduledAt: phoneNumbers.reclaimScheduledAt, forwardingDetectedAt: phoneNumbers.forwardingDetectedAt, forwardingConfirmedAt: phoneNumbers.forwardingConfirmedAt, forwardedFromE164: phoneNumbers.forwardedFromE164 }).from(phoneNumbers)
      .where(and(eq(phoneNumbers.id, input.phoneNumberId), eq(phoneNumbers.businessId, input.businessId))).limit(1);
    if (!number) return null;
    if (number.status !== "active" || number.reclaimScheduledAt) return { status: "disconnected", detected: false, confirmed: false, forwardedFrom: null, note: "Number is not active." };
    const global = await callForwardingStatusInTransaction(tx, input.businessId);
    const detectedThisNumber = Boolean(number.forwardingDetectedAt);
    if (detectedThisNumber) return { status: "connected", detected: true, confirmed: Boolean(number.forwardingConfirmedAt), forwardedFrom: number.forwardedFromE164, note: "Detected from an actual forwarded call." };
    if (global.detected) return { status: "awaiting_forwarding", detected: false, confirmed: Boolean(number.forwardingConfirmedAt), forwardedFrom: null, note: "Forwarding was detected on another number in this business." };
    if (global.confirmed) return { status: "verification_pending", detected: false, confirmed: true, forwardedFrom: null, note: "Owner confirmed manually; no forwarded call has been observed yet." };
    return { status: "awaiting_forwarding", detected: false, confirmed: false, forwardedFrom: null, note: "No forwarded call observed yet." };
  });
}

export type NumberActivityEvent = {
  id: string;
  type: "provisioning" | "routing" | "forwarding" | "release" | "error";
  at: string;
  title: string;
  detail: string | null;
};

/** Real milestones from claim records and the number row. No synthetic events. */
export async function getPhoneNumberActivity(
  context: DomainContext,
  input: { userId: string; businessId: string; phoneNumberId: string },
): Promise<NumberActivityEvent[] | null> {
  return await withBusinessTransaction(context.db, { ...input, actorType: "operator" }, async (tx) => {
    await requireBusinessMembership(tx, input);
    const [number] = await tx.select({
      id: phoneNumbers.id,
      createdAt: phoneNumbers.createdAt,
      forwardingDetectedAt: phoneNumbers.forwardingDetectedAt,
      forwardingConfirmedAt: phoneNumbers.forwardingConfirmedAt,
      reclaimScheduledAt: phoneNumbers.reclaimScheduledAt,
      updatedAt: phoneNumbers.updatedAt,
    }).from(phoneNumbers).where(and(eq(phoneNumbers.id, input.phoneNumberId), eq(phoneNumbers.businessId, input.businessId))).limit(1);
    if (!number) return null;
    const claims = await tx.select({
      id: onboardingNumberClaimEvents.id,
      status: onboardingNumberClaimEvents.status,
      purpose: onboardingNumberClaimEvents.purpose,
      requestedE164: onboardingNumberClaimEvents.requestedE164,
      providerOrderId: onboardingNumberClaimEvents.providerOrderId,
      reservedAt: onboardingNumberClaimEvents.reservedAt,
      purchasedAt: onboardingNumberClaimEvents.purchasedAt,
      completedAt: onboardingNumberClaimEvents.completedAt,
      lastError: onboardingNumberClaimEvents.lastError,
      createdAt: onboardingNumberClaimEvents.createdAt,
    }).from(onboardingNumberClaimEvents)
      .where(and(eq(onboardingNumberClaimEvents.businessId, input.businessId), eq(onboardingNumberClaimEvents.phoneNumberId, input.phoneNumberId)))
      .orderBy(desc(onboardingNumberClaimEvents.createdAt)).limit(50);

    const events: NumberActivityEvent[] = [{
      id: `number-created:${number.id}`,
      type: "provisioning",
      at: number.createdAt.toISOString(),
      title: "Number provisioned",
      detail: null,
    }];
    if (number.forwardingDetectedAt) events.push({ id: `forwarding-detected:${number.id}`, type: "forwarding", at: number.forwardingDetectedAt.toISOString(), title: "Forwarding detected", detail: "Observed from an inbound call." });
    if (number.forwardingConfirmedAt) events.push({ id: `forwarding-confirmed:${number.id}`, type: "forwarding", at: number.forwardingConfirmedAt.toISOString(), title: "Forwarding confirmed by owner", detail: "Manual confirmation; not automatic detection." });
    if (number.reclaimScheduledAt) events.push({ id: `release-scheduled:${number.id}`, type: "release", at: number.reclaimScheduledAt.toISOString(), title: "Release scheduled", detail: null });
    for (const claim of claims) {
      events.push({ id: `claim:${claim.id}`, type: claim.lastError ? "error" : "provisioning", at: (claim.completedAt ?? claim.purchasedAt ?? claim.reservedAt ?? claim.createdAt).toISOString(), title: `Number claim ${claim.status}`, detail: [claim.purpose, claim.requestedE164, claim.providerOrderId, claim.lastError].filter(Boolean).join(" · ") || null });
    }
    return events.sort((left, right) => right.at.localeCompare(left.at)).slice(0, 100);
  });
}
