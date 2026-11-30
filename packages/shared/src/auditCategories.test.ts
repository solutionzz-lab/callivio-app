import { describe, expect, it } from "vitest";

import { auditCategory, auditCategoryPrefixes } from "./auditCategories";

describe("audit categories", () => {
  it("maps known event prefixes", () => {
    expect(auditCategory("team.invitation_created")).toBe("team");
    expect(auditCategory("privacy.export_requested")).toBe("privacy");
    expect(auditCategory("api_key.created")).toBe("integrations");
    expect(auditCategory("something.unknown")).toBe("other");
  });
  it("exposes prefixes for tenant-scoped filtering", () => {
    expect(auditCategoryPrefixes("team")).toContain("team.%");
    expect(auditCategoryPrefixes("other")).toEqual([]);
  });
});
