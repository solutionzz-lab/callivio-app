/** Generic service categories for appointment-based businesses. Stored as tags, not a taxonomy table. */
export const SERVICE_CATEGORIES = [
  "general",
  "beauty",
  "hair",
  "wellness",
  "health",
  "fitness",
  "home_services",
  "professional",
  "other",
] as const;

export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number];

export const SERVICE_CATEGORY_TAG_PREFIX = "category:";

export function withServiceCategoryTag(tags: string[], category: ServiceCategory | ""): string[] {
  const without = tags.filter((tag) => !tag.startsWith(SERVICE_CATEGORY_TAG_PREFIX));
  return category ? [...without, `${SERVICE_CATEGORY_TAG_PREFIX}${category}`] : without;
}

export function isServiceCategory(value: unknown): value is ServiceCategory {
  return typeof value === "string" && (SERVICE_CATEGORIES as readonly string[]).includes(value);
}

export function serviceCategoryFromTags(tags: string[] | undefined): ServiceCategory | "" {
  const value = (tags ?? []).find((tag) => tag.startsWith(SERVICE_CATEGORY_TAG_PREFIX))?.slice(SERVICE_CATEGORY_TAG_PREFIX.length);
  return (SERVICE_CATEGORIES as readonly string[]).includes(value ?? "") ? value as ServiceCategory : "";
}
