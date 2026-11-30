import { describe, expect, it } from "vitest";

import { FAQ_CATEGORIES, faqCategoryFromTags, withFaqCategoryTag } from "./faqCategories";

describe("FAQ categories", () => {
  it("stores a category as a stable tag without duplicating it", () => {
    expect(withFaqCategoryTag(["hours", "prior"], "pricing")).toEqual(["hours", "prior", "category:pricing"]);
    expect(withFaqCategoryTag(["category:hours", "x"], "pricing")).toEqual(["x", "category:pricing"]);
    expect(withFaqCategoryTag(["x"], "")).toEqual(["x"]);
  });

  it("reads only known categories back from tags", () => {
    expect(faqCategoryFromTags(["x", "category:services"])).toBe("services");
    expect(faqCategoryFromTags(["category:unknown"])).toBe("");
    expect(faqCategoryFromTags(undefined)).toBe("");
  });

  it("keeps the catalog generic, not salon-specific", () => {
    expect(FAQ_CATEGORIES).toContain("general");
    expect(FAQ_CATEGORIES).toContain("support");
    expect(FAQ_CATEGORIES).not.toContain("haircut");
  });
});
