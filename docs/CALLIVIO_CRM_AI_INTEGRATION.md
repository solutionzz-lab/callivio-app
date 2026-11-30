# CALLIVIO AI — CRM Integration with the Receptionist (PROMPT 09/60)

## What the agent receives
The existing `BusinessContextSnapshot` contains business facts, hours, services, staff, rules and knowledge, plus `contactChannels` for the business's own numbers. It contains **no** contact identity, notes, appointment history or other customers' data. Prompt 09 keeps that boundary.

A new tool, `getCallerContext`, is offered only on phone calls with a verified `callerPhone`, and never in prospect demos or test chats. It returns exactly `{ returningCustomer: boolean }`. The domain lookup uses the business id bound to the tool context and the trusted caller number, excludes archived contacts, and counts calls and appointments for that one contact. Failures return `false`; they never surface an error to the caller.

## Privacy rules encoded in the tool
- The tool description tells the agent to use the result only for a warm greeting and never to tell the caller what it says.
- Caller ID is explicitly not proof of identity for appointment changes or protected information; those still go through the existing verification flows (`lookupAppointmentForChange`, OTP/PIN, `finalConfirmation`).
- Internal notes are not read by any agent tool and never enter the snapshot.
- No other customer's records are queryable: the lookup filters on `business_id` plus the exact verified phone inside a tenant transaction.

## Flow
Business identified by destination number → caller number normalized by the carrier → contact matched by `findOrCreateCallContactInTransaction` → call associated with that contact → `getCallerContext` may report returning status → booking/history tools continue through their existing verified paths.
