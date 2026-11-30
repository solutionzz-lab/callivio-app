# CALLIVIO AI — Google Calendar Integration (PROMPT 17/60)

## Implemented
Authorization-code OAuth with least-privilege scopes, offline access and consent prompt (`packages/providers/src/google/calendar.ts:22-42`); calendar list; paginated `events.list` busy blocks with fail-closed parsing; event create/update/cancel with client-event-id fallback; token refresh with reconnect-required error classification; encrypted token storage; per-business connection uniqueness; disconnect webhook/token retirement job.

## Not implemented
No push webhook registration, no `/api/webhooks/google`, and no Google booking-change reconciliation. The provider adapter does not implement the worker's booking-change interface. Availability is computed locally from mirrored busy blocks plus business hours — not from a live free/busy query.

## Configuration
`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `APP_BASE_URL`. Redirect URI is fixed in the provider config. Discovery failures surface in the integration card without credentials.

## Tests
Provider unit tests, OAuth route tests, calendar domain/worker tests and tenant-isolation suites exist. No live Google account test was performed here.
