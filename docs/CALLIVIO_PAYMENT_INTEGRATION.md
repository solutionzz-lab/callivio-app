# CALLIVIO AI — Payment Integration (PROMPT 12/60)

## Verified provider: Polar
`PolarBillingProvider` (`packages/providers/src/polar/polarBilling.ts`) implements hosted checkout creation with an idempotency header, usage event ingestion, customer portal sessions, cancel-at-period-end, set-cancel-at-period-end and managed-plan revoke. Credentials: `POLAR_ACCESS_TOKEN`, `POLAR_ORGANIZATION_ID`, optional `POLAR_API_BASE_URL`; webhook secret `POLAR_WEBHOOK_SECRET`. Product ids come from deployment configuration, never from the browser.

## Not interchangeable with Stripe
`StripeConnectProvider` is a Stripe **Connect** integration for partner packages and partner pools. It is not a direct-to-consumer subscription provider for CALLIVIO. The Billing surfaces in this milestone never call Stripe for a direct business.

## Webhook flow
`POST /api/webhooks/polar` verifies Standard Webhooks signatures, stores each delivery in `providerEvents` with `onConflictDoNothing` on `(provider, provider_event_id)`, and enqueues `billing.reconcile` only for fresh events. `reconcileBillingProviderEvent` applies plan/interval/state/period from the provider snapshot, ignores foreign plans, rejects stale snapshots, and upserts order/refund transactions. Worker retries use bounded backoff. Stripe Connect webhooks are verified with `stripe.verifyWebhook` and reconciled by reading provider state.

## Payment methods
CALLIVIO has no card token storage. The Payment Methods page opens the Polar-hosted portal through `POST /api/billing/portal`, which is admin-only and refuses managed accounts and businesses without a billing customer. Adding, replacing and removing cards happens on the provider's secure page.

## Not implemented
Provider-side refund initiation, local invoice PDF generation, and storing/reading raw card details or tokens. No production charge or checkout was performed during this milestone.
