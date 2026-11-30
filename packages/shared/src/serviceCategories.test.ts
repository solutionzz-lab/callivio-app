import { describe, expect, it } from "vitest";

import { isServiceCategory, SERVICE_CATEGORIES, serviceCategoryFromTags, withServiceCategoryTag } from "./serviceCategories";

describe("service categories", () => {
  it("validates stable ids", () => {
    expect(isServiceCategory("hair")).toBe(true);
    expect(isServiceCategory("haircut")).toBe(false);
  });
  it("keeps the catalog generic", () => {
    expect(SERVICE_CATEGORIES).toContain("wellness");
    expect(SERVICE_CATEGORIES).not.toContain("facial");
  });
  it("reads and writes category tags", () => {
    expect(withServiceCategoryTag(["x"], "hair")).toEqual(["x", "category:hair"]);
    expect(serviceCategoryFromTags(["category:wellness"])).toBe("wellness");
  });
});
