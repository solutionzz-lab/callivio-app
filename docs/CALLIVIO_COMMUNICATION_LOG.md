# CALLIVIO AI — Communication Log (PROMPT 13/60)

## Source of truth
`GET /api/communication-log` reads `messages` joined to `conversations`, `contacts` and `widgetVisitors` inside the active business transaction. There are no synthetic rows. Each record exposes channel, direction, status, provider status, provider message id, sender role, timestamp and associated contact where one exists.

## Authorization
The route uses `operatorRoute` (session + session-bound business). Full message bodies are returned only when `hasMinimumRole(role, "business_admin")`; other roles see metadata only. Business RLS is the second boundary.

## Filters and pagination
Server-side `search` (contact name/phone or message body, capped at 120 chars), `channel`, `status`, `direction`, `from`, `to`, `limit` (1–100) and `offset`. All predicates are parameterized `ilike`/`eq`/`gte`/`lte`. The UI provides the corresponding controls and paginates without loading the full history.

## Status mapping
`status` and `providerStatus` are displayed as stored. A provider acceptance is not presented as delivery; the UI never invents a "delivered" label. Provider errors are shown only as safe status values, never as raw payloads.
