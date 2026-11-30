# CALLIVIO AI — Call Security (PROMPT 10/60)

## Tenant boundary
`calls`, `conversations`, `conversationSessions`, `transcripts`, `storageObjects`, `inboxItems` and `auditLogs` are tenant tables under forced RLS on `business_id = app.current_business_id()`. Every new filter and projection in `listCalls`/`getCallDetail` keeps `businessId` in its first predicate. `operatorRoute` binds the business to the session before any handler runs, and the call detail route validates UUIDs.

## Recordings and transcripts
Recording URLs are generated only after call ownership is checked; audio bytes are proxied through an authenticated route with short-lived, private, no-store responses. `findDownloadableObject` rejects pending or expired objects. Transcript retrieval filters on both call and business ids. Copying a transcript from the UI is limited to owner/admin roles through the existing `canEditContacts` helper.

## Webhooks
Twilio HMAC and Telnyx Ed25519 signatures are validated before processing. Idempotency comes from unique constraints on calls, transcripts, outbox and provider events; `completeCall` uses a guarded update so a repeated or stale terminal webhook cannot finalize twice. Cross-provider event-timestamp ordering is not implemented and is not claimed.

## Export
`GET /api/calls/export` requires an operator session, applies the same tenant scope and filters as the history table, caps at 5,000 rows, records an audit entry with field names and count, neutralizes spreadsheet formulas, omits recordings and transcripts, and returns `Cache-Control: no-store`.

## PII
Search input is capped at 120 characters and parameterized. The UI shows contact names/phones only where the contact association exists in the same business. No provider credentials or webhook secrets are returned to the dashboard.
