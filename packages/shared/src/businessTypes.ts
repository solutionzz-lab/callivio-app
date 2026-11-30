/**
 * Business categories offered during onboarding. Kept in shared code so the
 * UI, API validation and future industry-specific setup all read one catalog
 * instead of hardcoding labels in multiple places.
 *
 * The stored value is a stable id, never a translated label.
 */
export const BUSINESS_TYPES = [
  { id: "salon_spa", label: "Salon or spa" },
  { id: "beauty_wellness", label: "Beauty and wellness" },
  { id: "service_company", label: "Other service business" },
] as const;

export type BusinessTypeId = (typeof BUSINESS_TYPES)[number]["id"];

export function isBusinessType(value: unknown): value is BusinessTypeId {
  return typeof value === "string" && BUSINESS_TYPES.some((type) => type.id === value);
}

export function businessTypeLabel(value: string): string {
  return BUSINESS_TYPES.find((type) => type.id === value)?.label ?? value;
}
