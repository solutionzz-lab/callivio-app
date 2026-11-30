# CALLIVIO AI — Webhook Security (PROMPT 16/60)

## Verified per provider
- **Twilio** (voice/SMS/status/staff-first): SDK signature validation over the reconstructed signed URL and parameters. No replay cache; downstream dedupe by provider SID.
- **Telnyx** (voice/SMS/status): Ed25519 over `timestamp|rawBody` with ±300s tolerance; TeXML URL secret fallback is timing-safe but weaker and documented.
- **Polar**: Standard Webhooks HMAC with id/timestamp validation and `providerEvents` idempotency.
- **Stripe Connect**: `constructEvent` signature verification and event-id dedupe.
- **Google Calendar / Cal.com / Calendly / Instagram**: HMAC validation; calendar routes also have per-IP/per-connection rate limits and 256 KB body caps.
- **OpenAI Live**: SDK `unwrap` validation and idempotent session attach.

## Gaps
No uniform body-size cap for Twilio/Telnyx/Polar/Stripe/OpenAI, no uniform per-provider rate limiting, and no shared replay-cache table for carriers. Polar/Stripe use event-id dedupe; Twilio/Telnyx rely on provider-SID dedupe downstream. Tenant mapping always uses trusted server-side identifiers or signature-authenticated lookups.

## Changes in this milestone
None. A rushed global middleware could break legitimate retries, so this is documented as a follow-up with per-provider tests.
