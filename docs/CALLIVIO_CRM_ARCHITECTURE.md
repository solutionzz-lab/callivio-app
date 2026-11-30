# CALLIVIO AI — CRM Architecture (PROMPT 09/60)

## Existing model reused
Customers are `contacts`, not a separate entity: `contacts` (`packages/db/src/schema/index.ts:828`) carries id, business, name, phone, email, timezone, locale, SMS consent, operator block and Instagram id. `calls.contact_id`, `conversations.contact_id`, `appointments.contact_id` and `widget_visitors.contact_id` link all activity back to a contact. `messages` link through conversations; `transcripts` link through calls. `audit_logs` records operator changes. All are tenant tables under forced RLS.

The receptionist's inbound path already associates a call with a contact: `findOrCreateCallContactInTransaction` (`packages/domain/src/server/voice.ts:74`) resolves the carrier's E.164 number inside the business, and `startCall` is idempotent on `(provider, provider_call_id)` so webhook retries reuse the same call, conversation and contact. SMS deduplicates on `providerEvents` and `messages.provider_message_id` (`sms.ts:204-272`).

## Added in Prompt 09
- **Leads as a view over contacts**: nullable `contacts.lead_status`, `follow_up_at`, `follow_up_done_at`; no new lead entity and no duplicate customer rows. This follows the unresolved BA-10 business decision using the lower-risk option.
- **Safe archive**: nullable `contacts.archived_at`. `DELETE /api/contacts/[id]` now archives instead of hard-deleting; `PATCH { archived: false }` restores. Historical calls, chats and appointments keep their contact.
- **Internal notes**: new `contact_notes` table with forced RLS, author id and audit entries.
- **Server-side CRM reads**: `getCrmOverview`, `getContactTimeline`, `listContactNotes`, `getCallerContextForAgent` in `packages/domain/src/server/crm.ts`; `listContacts` and `getContactDetail` extended with filters and counts.
- **Admin surfaces**: `/contacts` now renders `CrmSurface` with overview, directory, leads, activity and segments tabs; the contact profile has a CRM tab with stage, counts, notes and timeline.

## Data flow
Inbound call → E.164 caller number → business-scoped contact match/creation → call linked to contact → profile counts and timeline read from the same rows → agent receives only a returning-customer boolean from the verified number.

## Known limitations
No saved/custom segments (dynamic filters only), no merge lineage, no contact tags, no spending or lifetime-value metrics, no bulk edit, no follow-up reminder delivery job. The local development database still uses legacy `lobbystack_*` role names; migration `0220` grants to both old and new names.
