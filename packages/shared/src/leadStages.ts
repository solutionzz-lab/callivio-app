/** CRM lead stages. Leads are a view over contacts, not a separate entity. */
export const LEAD_STAGES = ["new", "contacted", "interested", "converted", "not_interested"] as const;

export type LeadStage = (typeof LEAD_STAGES)[number];

/** Stages that still need follow-up. `converted` and `not_interested` are closed. */
export const OPEN_LEAD_STAGES: readonly LeadStage[] = ["new", "contacted", "interested"];

export function isLeadStage(value: unknown): value is LeadStage {
  return typeof value === "string" && (LEAD_STAGES as readonly string[]).includes(value);
}

/** Dynamic segments. Counts come from real contact/call/appointment records. */
export const CRM_SEGMENTS = [
  "new_customers",
  "returning_customers",
  "upcoming_appointments",
  "no_recent_interaction",
  "leads",
  "cancelled_appointments",
  "completed_appointments",
] as const;

export type CrmSegment = (typeof CRM_SEGMENTS)[number];

export function isCrmSegment(value: unknown): value is CrmSegment {
  return typeof value === "string" && (CRM_SEGMENTS as readonly string[]).includes(value);
}
