# CALLIVIO AI — Widget Security (PROMPT 18/60)

## Public identity
A widget key (`wk_live_*`, 24 random bytes base64url) is stored as a SHA-256 hash and resolved via `app.resolve_business_by_widget_key`, which requires an active key and active business. The public identifier never grants dashboard access.

## Origin enforcement
Operators configure allowed origins; normalization accepts bare hosts as HTTPS. `/api/widget/session` requires an `Origin` header and uses strict policy (no admin/localhost exemptions), while other widget routes require the signed session token plus `x-widget-parent-origin` and re-check strict origin. Per-operation Redis rate limits cover loader lookup, session, chat, history, stream, config and lead. Client IPs are hashed using a configured trusted ingress header.

## Token and iframe
Session tokens are HMAC-signed (`WIDGET_SESSION_SECRET` → `BETTER_AUTH_SECRET`), expire in one hour and are refreshed before expiry. The iframe is sandboxed; `postMessage` is filtered by expected origin and `event.source`. Incoming message text is rendered as sanitized markdown, never executable HTML.

## Tenant isolation
Every domain call uses `withBusinessTransaction` with the business from the trusted session token; messages, conversations, visitors and leads are filtered by that business. RLS is the second boundary.

## Limitations
The sandbox uses both `allow-scripts` and `allow-same-origin`, which weakens isolation for same-origin code; this is inherited architecture. There is no DNS-based origin verification — origin enforcement happens on requests. No per-turn rate limit beyond the configured chat windows, and no dedicated CORS suite for all widget routes.
