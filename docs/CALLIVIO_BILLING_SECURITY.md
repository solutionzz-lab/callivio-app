# CALLIVIO AI — Billing Security (PROMPT 12/60)

## Tenant isolation
`billingAccounts`, `billingCheckoutRequests`, `billingTransactions`, `billingUsageEvents`, `billingUsageMonths` and `businessNumberCharges` are tenant tables under forced RLS on `business_id = app.current_business_id()`. `operatorRoute` binds the business to the authenticated session; the new transactions route additionally filters on that business id and requires an admin role. Cross-tenant invoice and usage retrieval therefore returns empty or 403, never another business's data.

## Provider credentials and payment data
Polar and Stripe secret keys, webhook secrets and product ids stay server-side. `POST /api/billing/portal` constructs the provider client on the server and returns only the hosted URL. No card number, CVV or payment token is stored or rendered by CALLIVIO; the Payment Methods page says so explicitly.

## Webhook security
Polar Standard Webhooks signatures and Stripe Connect signatures are verified before any database write. Each delivery is deduplicated by `(provider, provider_event_id)`; only fresh events enqueue reconciliation. Reconciliation uses advisory locks, stale-snapshot checks and provider read-back. Unsigned or unattributable events never change subscription state.

## Checkout and activation
Checkout creation requires `requireBusinessAdmin` and `requireBusinessCapability("billing")`, validates plan/interval against server options, reuses one open request per user/plan and supersedes conflicting plans. Only a verified provider webhook activates a paid subscription; the success URL only polls checkout status.

## Tests
New invoice UI tests cover provider links, empty state and server-side search. Existing Polar/Stripe provider, webhook, checkout, reconciliation, entitlement and tenant suites were re-run; see the completion report for results.
