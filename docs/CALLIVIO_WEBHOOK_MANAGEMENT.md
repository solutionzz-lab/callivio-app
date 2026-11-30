# CALLIVIO AI — Webhook Management (PROMPT 17/60)

## Existing management
`/workspace/webhooks` supports creating endpoints, event selection, enable/disable, secret rotation, endpoint deletion, delivery history and resending eligible failed deliveries. The Integrations Hub links to this page; no duplicate management UI was created.

## Security
URL policy allows HTTPS only outside development, rejects credentials in URLs, private IPs and blocked hostnames; DNS resolution is pinned to the checked address and redirects are not followed. Signatures use Standard Webhooks HMAC over `id.timestamp.body`. Delivery uses an outbox with bounded exponential retries, per-attempt records, stale-job guards and final failure disabling after sustained failure. Secrets are encrypted and shown once.

## Inbound provider webhooks
Twilio, Telnyx, Polar, Stripe Connect, Cal.com, Calendly, Instagram and OpenAI Live each verify provider-specific signatures and use server-side tenant mapping. Calendar routes additionally apply per-IP and per-connection rate limits plus 256 KB body caps.

## Gaps
No uniform request-size cap or rate limiter for Twilio/Telnyx/Polar/Stripe/OpenAI routes and no shared replay cache for carriers. Documented rather than changed, to avoid breaking legitimate retries.
