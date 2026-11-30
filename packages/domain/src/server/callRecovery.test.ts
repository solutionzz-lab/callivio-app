import { describe, expect, it } from "vitest";

import { classifyMissedCall, nextActionAt, requireRecoveryPermission } from "./callRecovery";

describe("missed call classification", () => {
  it("never marks a handled call as missed", () => {
    expect(classifyMissedCall({ status: "completed", disposition: "caller_finished", transferState: null, providerDurationSeconds: 120, summaryKind: "summary" })).toBeNull();
    expect(classifyMissedCall({ status: "transferred", disposition: "transferred", transferState: "completed", providerDurationSeconds: 90, summaryKind: null })).toBeNull();
  });

  it("never marks a booked or message-taking call as missed", () => {
    expect(classifyMissedCall({ status: "completed", disposition: "caller_finished", transferState: null, providerDurationSeconds: 200, summaryKind: "booked" })).toBeNull();
    expect(classifyMissedCall({ status: "completed", disposition: "caller_finished", transferState: null, providerDurationSeconds: 200, summaryKind: "message_taking" })).toBeNull();
  });

  it("skips spam, abuse and blocked contacts", () => {
    expect(classifyMissedCall({ status: "started", disposition: "spam_ended", transferState: null, providerDurationSeconds: 5, summaryKind: null })).toBeNull();
    expect(classifyMissedCall({ status: "started", disposition: "blocked_contact", transferState: null, providerDurationSeconds: 0, summaryKind: null })).toBeNull();
  });

  it("separates provider failures from abandonment", () => {
    expect(classifyMissedCall({ status: "started", disposition: "connection_lost", transferState: null, providerDurationSeconds: 30, summaryKind: null })).toMatchObject({ category: "provider_failure", source: "provider" });
    expect(classifyMissedCall({ status: "started", disposition: "caller_hung_up", transferState: null, providerDurationSeconds: 4, summaryKind: null })).toMatchObject({ category: "abandoned" });
  });

  it("treats a call with no media as disconnected before any response", () => {
    expect(classifyMissedCall({ status: "started", disposition: "caller_finished", transferState: null, providerDurationSeconds: 0, summaryKind: null })).toMatchObject({ category: "disconnected_before_response" });
  });

  it("reads no answer, busy and abandonment from the disposition", () => {
    expect(classifyMissedCall({ status: "started", disposition: "no_answer", transferState: null, providerDurationSeconds: 0, summaryKind: null })?.category).toBe("no_answer");
    expect(classifyMissedCall({ status: "started", disposition: "busy", transferState: null, providerDurationSeconds: 0, summaryKind: null })?.category).toBe("busy");
    expect(classifyMissedCall({ status: "started", disposition: "caller_abandoned", transferState: null, providerDurationSeconds: 12, summaryKind: null })?.category).toBe("abandoned");
  });

  it("treats a failed transfer as its own category", () => {
    expect(classifyMissedCall({ status: "transferred", disposition: "transferred", transferState: "failed", providerDurationSeconds: 60, summaryKind: null })).toMatchObject({ category: "transfer_failed" });
  });
});

describe("retry windows", () => {
  it("keeps a due time inside the window", () => {
    const from = new Date("2030-01-08T10:00:00Z");
    expect(nextActionAt(from, 60, 9, 17).getUTCHours()).toBe(11);
  });

  it("moves a due time past the window to the next opening", () => {
    const from = new Date("2030-01-08T16:30:00Z");
    const next = nextActionAt(from, 120, 9, 17);
    expect(next.getUTCHours()).toBe(9);
    expect(next.getUTCDate()).toBe(9);
  });
});

describe("recovery permissions", () => {
  it("lets viewers read but not manage callbacks or rules", () => {
    expect(() => requireRecoveryPermission("viewer", "call_recovery.view")).not.toThrow();
    expect(() => requireRecoveryPermission("viewer", "call_recovery.callbacks.manage")).toThrow();
    expect(() => requireRecoveryPermission("viewer", "call_recovery.rules.manage")).toThrow();
    expect(() => requireRecoveryPermission("viewer", "call_recovery.messages.send")).toThrow();
  });

  it("lets schedulers manage callbacks but reserves rules and analytics for admins", () => {
    expect(() => requireRecoveryPermission("scheduler", "call_recovery.callbacks.manage")).not.toThrow();
    expect(() => requireRecoveryPermission("scheduler", "call_recovery.messages.send")).not.toThrow();
    expect(() => requireRecoveryPermission("scheduler", "call_recovery.rules.manage")).toThrow();
    expect(() => requireRecoveryPermission("business_admin", "call_recovery.rules.manage")).not.toThrow();
    expect(() => requireRecoveryPermission("business_admin", "call_recovery.analytics.view")).not.toThrow();
  });
});