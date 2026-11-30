# CALLIVIO AI — Lead Management (PROMPT 09/60)

## Model
A lead is a contact with `lead_status` set. Stages are stable ids from `packages/shared/src/leadStages.ts`: `new`, `contacted`, `interested`, `converted`, `not_interested`. `converted` marks a customer; `not_interested` closes the lead. Contacts without a stage remain ordinary customers, so existing businesses are unaffected.

This follows the view-over-contacts option in decision BA-10. Converting a lead sets `converted` on the same contact, so no duplicate customer is created and all calls, messages and appointments stay attached.

## Operations
- `PATCH /api/contacts/[id]/lead` accepts `{ leadStatus, followUpAt, followUpDoneAt }`; all fields optional but at least one required. Dates are ISO instants; an empty string clears them.
- `setContactLead` validates the stage inside the domain, locks the contact row, writes an audit entry with the previous and next stage, and publishes a realtime invalidation.
- The Leads tab lists contacts with stage `new` by default; the stage filter can switch to contacted/interested/converted/not interested. The follow-up date field filters visually in the profile; business-wide follow-up counts come from the overview.

## Follow-ups and reminders
Follow-up date and completion are stored, but no reminder job was added in this milestone. `unresolvedFollowUps` in the overview counts contacts whose follow-up date has passed and is not marked done. No claim of delivery is made.

## Limitations
No assignment to staff, no qualification score, no pipeline drag-and-drop, no saved lead views, no bulk stage change, no email campaigns.
