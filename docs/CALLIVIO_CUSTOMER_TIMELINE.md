# CALLIVIO AI — Customer Timeline (PROMPT 09/60)

## Source records
`getContactTimeline` (`packages/domain/src/server/crm.ts`) merges five real record types inside one tenant transaction:

| Event | Source | Ordering key |
|---|---|---|
| Call | `calls` where `contact_id` matches | `started_at` |
| Message | `messages` joined to `conversations.contact_id` | `created_at` |
| Appointment | `appointments` joined to services and contacts | `created_at` |
| Internal note | `contact_notes` | `created_at` |
| Lead update / archive | `audit_logs` with `event_type` `contact.lead_updated` / `contact.archived` | `created_at` |

All queries are business-scoped and an optional `contactId` narrows to one person. Results are sorted by timestamp descending and capped at 200. Missing optional data (no staff, no body, no contact name) stays empty; nothing is synthesized.

Where call transcripts and summaries exist, they remain on the authorized call detail surface (`/inbox?call=<id>`). The CRM timeline links to that surface instead of duplicating transcript data. Notes stay internal and never enter a tool result.

## Profile counts
`getContactDetail` returns activity counts plus grouped call outcomes (`completed`, `missed`, `transferred`) and appointment statuses. Call outcome classification uses the same SQL rules as `/api/analytics`: a transfer counts once it went out, a disposition matching miss/voicemail/busy/no_answer counts as missed, and a completed call needs provider duration or a completed status. Upcoming appointments are those after now with a non-final status.
