# CALLIVIO AI — Integration Health (PROMPT 17/60)

## Local health endpoint
`GET /api/integrations/health` derives health **only** from stored local state: calendar connection status/errors/freshness, webhook endpoint failure counters, active phone numbers, billing state and API key counts. It maps to `healthy`, `degraded`, `authentication_required`, `disconnected` and `unknown`, with a safe detail string. It returns `checkedAt` and explicitly states that no live provider check was performed.

## Existing remote signals
Calendar sync failures set `status=error`, store `lastSyncError`, emit `integration.calendar_sync_failed`, alert once and queue retries. Webhook deliveries track attempts, responses, errors and final disablement. Calendar webhook registration uses a 2-minute lease. Provider discovery options/warnings come from the existing `/api/integrations` call.

## Not implemented
No active provider probe, no expiring-credential countdown from provider APIs, no central health-event table, no periodic health-check worker beyond existing reconcile/scheduler jobs, and no retry button for calendar sync in the hub (existing card has Refresh). The hub reports `unknown` for deployment-managed email/SMS and Zapier/MCP rather than guessing.
