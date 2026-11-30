# CALLIVIO AI — Integration Security (PROMPT 17/60)

## Tenant and role boundaries
All integration tables are tenant tables under forced RLS. `operatorRoute` binds business id to the session. `/api/integrations`, the new health endpoint and audit-based activity are session-scoped; `/integrations` requires the `setup` capability and audit activity requires an admin role.

## Credentials
OAuth tokens and webhook secrets are encrypted at rest with SecretBox/`ENCRYPTION_KEY`; API keys and MCP tokens are hashed with peppered HMAC. No secret appears in `/api/integrations`, `/api/integrations/health`, the hub UI, logs or audit metadata. One-time secret displays use `SecretReveal` with `ph-no-capture`.

## OAuth and callbacks
Calendar state is signed, provider/kind-scoped, 10-minute and single-use; redirect URIs are fixed server-side; host handoff only to a still-resolving verified partner host. PKCE is used for Calendly. Rate limits apply to IP, user and business.

## Webhooks
Inbound signatures are verified per provider; outbound webhook destinations are SSRF-guarded and deliveries use signed payloads with bounded retries. Duplicate provider events are deduplicated by event ids or delivery hashes.

## Tests
Provider, OAuth route, calendar/worker, webhook/SSRF, API key and tenant isolation suites were executed; see the final report. No live provider credentials were used.
