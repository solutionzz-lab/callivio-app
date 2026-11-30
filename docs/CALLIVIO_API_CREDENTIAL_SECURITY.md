# CALLIVIO AI — API Credential Security (PROMPT 16/60)

## Business API keys
`api_keys` stores a prefix and HMAC-SHA256 hash (pepper derived from `ENCRYPTION_KEY`), scopes, creator/revoker, last-used timestamp and revocation timestamp. Plaintext is displayed exactly once at creation. `app.resolve_api_key` is a security-definer resolver; revoked keys and inactive businesses fail. Per-key rate limits and throttled last-used updates exist. Creation, update and revocation are audited.

## Third-party credentials
`SecretBox` (AES-256-GCM) encrypts OAuth access/refresh tokens and calendar webhook secrets before storage. `GET /api/integrations` returns only a safe projection without encrypted fields. Worker jobs decrypt server-side. Webhook secrets returned by creation/rotation endpoints are shown once.

## Gaps
No key expiration, IP allowlist, per-request scope audit detail, key anomaly alerting, or provider-key versioning/rotation. `ENCRYPTION_KEY` rotation currently invalidates stored secrets and requires a coordinated migration. These are documented rather than simulated.
