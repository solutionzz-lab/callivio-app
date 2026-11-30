# Recovery Security

## Tenant isolation

All four recovery tables carry `business_id` with forced RLS. Every query filters by the request's business. A guessed opportunity ID from another tenant cannot be read or changed.

## RBAC

`call_recovery.view` starts at viewer, callbacks and messages at scheduler, rules, analytics and outbound-call permission at business_admin. Every permission is checked in the domain layer inside the business transaction.

## Consent and contact safety

SMS requires `smsConsentStatus = granted` and no operator block. Missing consent records an `unreachable` attempt instead of sending. There is no outbound dial adapter, so no automated calls are made. `do_not_contact` is a terminal state.

## Audit

- `call_recovery.opportunity.created`
- `call_recovery.opportunity.updated`
- `call_recovery.rules.updated`
- `call_recovery.template.saved`

Manual notes are stored as staff-only attempts and never enter customer transcripts.

## Data handling

Caller phone numbers are stored only on the opportunity when the call had one. Log payloads carry statuses and IDs, not message bodies or customer details. Retention of transcripts and recordings follows the existing content-retention policy.
