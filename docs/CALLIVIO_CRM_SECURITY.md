# CALLIVIO AI — CRM Security and Privacy (PROMPT 09/60)

## Tenant boundary
Every CRM table (`contacts`, `contact_notes`, `calls`, `conversations`, `messages`, `appointments`, `audit_logs`) is in `allTenantTables` with forced RLS on `business_id = app.current_business_id()`. `operatorRoute` resolves the business from the session, checks membership and rejects a mismatched `businessId` before the handler runs. Domain functions re-check membership inside `withBusinessTransaction`.

## IDOR protection
Contact detail, notes, lead updates, archive/restore and the timeline all filter on both `contact_id`/`note_id` and the session's `business_id`. A missing or foreign row returns 404 or `false`; no update is attempted. Note edits require the author or a business admin; the check runs against the row's `author_user_id` inside the transaction.

## Export
CSV export is an authenticated operator route with the same filters as the directory, a 5,000-row cap, an audit entry (actor, count, fields), and formula-injection neutralization. Transcripts and recordings are excluded. Responses use `Cache-Control: no-store`.

## Notes and caller privacy
`contact_notes` is internal-only. No agent tool, snapshot field or public API operation reads it. The only caller-facing CRM signal is the returning-customer boolean from `getCallerContext`, which carries no name, note, appointment or contact id.

## Verification
Existing verification for appointment changes is unchanged: caller phone match plus time/service facts, OTP or keypad PIN when configured, and explicit final confirmation before a change is committed. Recycle/shared phone numbers therefore cannot authorize changes by themselves.

## Tests
New unit suites cover lead-stage validation, CRM input validation, audit writes, safe archival and CSV formula neutralization. Existing tenant, call-association, widget-identity and consent suites were re-run; results are in the completion report.
