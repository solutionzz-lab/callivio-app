# CALLIVIO AI — Integration Architecture (PROMPT 17/60)

## Layers
1. **Adapters** (`packages/providers/src/{google,calcom,calendly,twilio,telnyx,polar,email,stripe}`) hold provider-specific HTTP, OAuth and webhook logic.
2. **Domain services** (`packages/domain/src/server/calendar.ts`, `publicApi/*`, `oauth/*`) normalize behavior, enforce tenant scope, encrypt credentials and write audit rows.
3. **Workers** (`apps/worker/src/calendarJobs.ts`, `webhookJobs.ts`) reconcile busy blocks, sync appointments, deliver webhooks and sweep retired connections.
4. **Admin APIs/UI** expose verified state only.

## State model
Calendar connections are unique per `(business, provider, external account)`, with encrypted tokens, sync cursor, status, `lastSyncedAt`/`lastSyncError`, webhook registration lease and disconnect timestamp. Webhook endpoints have encrypted signing secrets, status, failure counters and delivery attempts. MCP grants are hashed-token OAuth consents with revocation on role loss.

## Credential handling
`SecretBox` (AES-256-GCM) encrypts tokens and webhook secrets with `ENCRYPTION_KEY`. Calendar OAuth state is signed and single-use; redirect URIs are fixed in provider config. API keys are HMAC-hashed with a pepper from the same secret. No secret is returned by `/api/integrations` or the new health endpoint.

## Hub data flow
`/integrations` reads `/api/integrations` (existing real connection/discovery data) and `/api/integrations/health` (local stored signals). Integration activity uses `/api/audit?category=integrations` from Prompt 16. No new provider requests occur on dashboard render.
