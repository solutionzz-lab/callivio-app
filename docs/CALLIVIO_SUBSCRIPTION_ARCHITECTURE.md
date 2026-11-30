# CALLIVIO AI — Subscription Architecture (PROMPT 12/60)

## Existing implementation
Direct subscriptions are billed by **Polar**, not Stripe. `billingAccounts` holds one account per business (`unique(business_id)`) with plan, interval, Polar customer/subscription ids, subscription state, current period and overage settings. `billingCheckoutRequests` tracks server-created hosted checkouts; `billingTransactions` mirrors Polar orders and refunds from verified webhooks. Stripe Connect exists only for partner packages and partner-billed businesses.

Plan presentation uses `billingPlanCatalog` and `planCards` from `packages/shared/src/billing.ts`; the values are legacy/current catalog values, not CALLIVIO-final prices (decision CD-13 / BA-01). The server re-derives the effective plan and entitlement with `loadBillingContext`, so frontend plan cards never authorize anything.

## Added in Prompt 12
- Sub-pages under the existing `/workspace/billing` route: Subscription, Invoices, Payment Methods and Billing Settings, with a shared section navigation strip also added to Billing and Usage.
- `GET /api/billing/transactions`: admin-only, tenant-scoped, paginated invoice/payment history with search, status, kind and date filters over provider-confirmed `billingTransactions` rows.
- Invoice history UI with provider-hosted invoice links, formula-safe money formatting, honest empty/error states and no locally generated invoices.
- Payment Methods page that delegates all card operations to the Polar-hosted customer portal and states clearly that CALLIVIO stores no card data or tokens.
- Subscription page showing the confirmed account's plan, state, interval, renewal and entitlement, with existing upgrade/cancel/portal operations.

## Lifecycle
Checkout is created server-side via `/api/billing/checkout` and a worker calls Polar with idempotency. Activation happens only when a signed Polar webhook is reconciled (`reconcileBillingProviderEvent`) under an advisory lock with stale-event protection. Renewal, upgrade/downgrade (through the provider portal), cancellation at period end and managed-plan takeover follow the same verified-event path. Returning from a checkout URL never activates a subscription by itself.

## Known limitations
No final CALLIVIO prices or allowances, no in-app Stripe direct checkout, no provider refund initiation, and no locally generated PDF invoices.
