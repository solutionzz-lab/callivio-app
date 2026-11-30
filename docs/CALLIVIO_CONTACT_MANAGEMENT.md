# CALLIVIO AI — Contact Management (PROMPT 09/60)

## Data model
`contacts` holds one person per business. The partial unique index `(business_id, phone) WHERE phone IS NOT NULL` prevents duplicates for callers and texts; the Instagram id has its own partial unique index. Email is indexed but not unique, since two people can share an inbox.

## Identity matching
- `findOrCreateContactByPhone` looks up an exact phone inside one business and inserts with `ON CONFLICT DO NOTHING`; a racing second call/text re-reads the row the first created (`contacts.ts:16-26`).
- `insertContactInTransaction` rejects a phone already used by another contact with 409 `contact_exists`, including the existing contact id.
- `registerWidgetVisitor` matches website visitors by email first, then phone, links without mutating the matched contact, and backfills only chats that had no contact (`conversations.ts:288-359`).
- Numbers coming from carriers are already E.164; visitor-typed numbers are normalized at the widget lead API (`app/api/widget/lead/route.ts:36-43`). The dashboard phone field validates before saving.

No fuzzy name matching and no cross-business merging. A recycled phone number can still match a prior contact, which is why phone alone never authorizes protected changes.

## Directory
`GET /api/contacts?businessId&search&leadStatus&segment&from&to&sort&limit&offset` returns tenant-scoped rows with call/message/appointment counts, channels, last interaction, last and upcoming appointment, lead stage and follow-up dates. `limit` is clamped to 1–100; `search` is capped at 120 characters and uses parameterized `ilike`.

The UI provides text search, stage filter, sort (recent/name/date added/most calls), added-after/added-before dates, pagination and CSV export.

## Create, edit, archive
`POST /api/contacts` requires a name and validates phone/email. `PATCH /api/contacts/[id]` updates name/email, SMS block or archived state. `DELETE` archives; contacts with linked history are never hard-deleted by the dashboard. `deleteContact` still exists in the domain for standalone records but the operator route no longer uses it.

## Export
`GET /api/contacts/export` respects the same filters, caps at 5,000 rows, writes an audit entry with field names and row count, prefixes cells beginning with `= + - @ tab CR` to prevent spreadsheet formula injection, and never includes transcripts or recordings.
