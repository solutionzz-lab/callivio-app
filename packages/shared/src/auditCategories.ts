export const AUDIT_CATEGORIES = [
  "authentication",
  "account",
  "team",
  "receptionist",
  "knowledge",
  "telephony",
  "appointments",
  "customers",
  "calls",
  "billing",
  "integrations",
  "privacy",
  "security",
  "other",
] as const;

export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];

const PREFIXES: ReadonlyArray<readonly [string, AuditCategory]> = [
  ["auth.", "authentication"],
  ["account.", "account"],
  ["team.", "team"],
  ["agent.", "receptionist"],
  ["receptionist.", "receptionist"],
  ["knowledge.", "knowledge"],
  ["phone_number.", "telephony"],
  ["phoneNumbers.", "telephony"],
  ["calendar_connection.", "telephony"],
  ["appointment.", "appointments"],
  ["calendar.", "appointments"],
  ["contact.", "customers"],
  ["customer.", "customers"],
  ["call.", "calls"],
  ["voice.", "calls"],
  ["billing.", "billing"],
  ["invoice.", "billing"],
  ["payment.", "billing"],
  ["api_key.", "integrations"],
  ["webhook.", "integrations"],
  ["oauth.", "integrations"],
  ["integration.", "integrations"],
  ["privacy.", "privacy"],
  ["export.", "privacy"],
  ["security.", "security"],
];

/** SQL LIKE prefixes for a category, used by tenant-scoped audit queries. */
export function auditCategoryPrefixes(category: AuditCategory): readonly string[] {
  const found = PREFIXES.filter(([, value]) => value === category).map(([prefix]) => `${prefix}%`);
  return found.length ? found : category === "other" ? [] : [];
}

/** Categories are derived from the stored event type; nothing is inferred about success. */
export function auditCategory(eventType: string): AuditCategory {
  return PREFIXES.find(([prefix]) => eventType.toLowerCase().startsWith(prefix.toLowerCase()))?.[1] ?? "other";
}
