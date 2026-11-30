import { describe, expect, it } from "vitest";

import { CRM_SEGMENTS, isCrmSegment, isLeadStage, LEAD_STAGES, OPEN_LEAD_STAGES } from "./leadStages";

describe("CRM catalog", () => {
  it("validates lead stages", () => {
    expect(isLeadStage("interested")).toBe(true);
    expect(isLeadStage("vip")).toBe(false);
    expect(OPEN_LEAD_STAGES).not.toContain("converted");
    expect(LEAD_STAGES).toContain("not_interested");
  });
  it("validates dynamic segments", () => {
    expect(isCrmSegment("upcoming_appointments")).toBe(true);
    expect(isCrmSegment("high_value")).toBe(false);
    expect(CRM_SEGMENTS).not.toContain("lifetime_value");
  });
});
