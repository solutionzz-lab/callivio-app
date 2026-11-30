/** Stable FAQ category ids. Labels are translated in the admin locale files. */
export const FAQ_CATEGORIES = [
  "general",
  "services",
  "pricing",
  "appointments",
  "cancellation",
  "hours",
  "location",
  "payments",
  "support",
] as const;

export type FaqCategory = (typeof FAQ_CATEGORIES)[number];

export const FAQ_CATEGORY_TAG_PREFIX = "category:";

export function withFaqCategoryTag(tags: string[], category: FaqCategory | ""): string[] {
  const without = tags.filter((tag) => !tag.startsWith(FAQ_CATEGORY_TAG_PREFIX));
  return category ? [...without, `${FAQ_CATEGORY_TAG_PREFIX}${category}`] : without;
}

export function faqCategoryFromTags(tags: string[] | undefined): FaqCategory | "" {
  const value = (tags ?? []).find((tag) => tag.startsWith(FAQ_CATEGORY_TAG_PREFIX))?.slice(FAQ_CATEGORY_TAG_PREFIX.length);
  return (FAQ_CATEGORIES as readonly string[]).includes(value ?? "") ? value as FaqCategory : "";
}
