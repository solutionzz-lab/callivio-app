import { describe, expect, it } from "vitest";

import { FEEDBACK_PERMISSIONS, feedbackKindFor, hashFeedbackToken, requireFeedbackPermission } from "./customerFeedback";

describe("feedback permissions", () => {
  it("lets viewers read responses but not manage requests or automation", () => {
    expect(() => requireFeedbackPermission("viewer", "feedback.responses.view")).not.toThrow();
    expect(() => requireFeedbackPermission("viewer", "feedback.requests.manage")).toThrow();
    expect(() => requireFeedbackPermission("viewer", "feedback.automation.manage")).toThrow();
  });

  it("lets schedulers send requests and manage recovery, not templates or exports", () => {
    expect(() => requireFeedbackPermission("scheduler", "feedback.requests.manage")).not.toThrow();
    expect(() => requireFeedbackPermission("scheduler", "feedback.service_recovery.manage")).not.toThrow();
    expect(() => requireFeedbackPermission("scheduler", "feedback.templates.manage")).toThrow();
    expect(() => requireFeedbackPermission("business_admin", "feedback.templates.manage")).not.toThrow();
    expect(() => requireFeedbackPermission("business_admin", "feedback.export")).not.toThrow();
  });

  it("names all ten permissions", () => {
    expect(FEEDBACK_PERMISSIONS).toHaveLength(10);
  });
});

describe("feedback tokens", () => {
  it("hashes a token to a stable 64-character digest", () => {
    const hash = hashFeedbackToken("a-secure-token");
    expect(hash).toMatch(/^[0-9a-f]{64}$/u);
    expect(hash).toBe(hashFeedbackToken("a-secure-token"));
    expect(hash).not.toBe(hashFeedbackToken("another-token"));
  });
});

describe("feedback templates", () => {
  it("maps an interaction to the request template kind", () => {
    expect(feedbackKindFor("appointment")).toBe("appointment_request");
    expect(feedbackKindFor("call")).toBe("post_call_request");
    expect(feedbackKindFor("web_chat")).toBe("post_service_request");
    expect(feedbackKindFor("staff")).toBe("post_service_request");
  });
});