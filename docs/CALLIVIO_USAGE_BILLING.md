# CALLIVIO AI — Usage Billing (PROMPT 12/60)

## Separation of concerns
**Subscription billing** is the recurring Polar plan charge: amount, interval, renewal and status. **Usage billing** is measured activity (voice seconds, SMS segments, chat tokens, outbound attempts) recorded in `billingUsageEvents` and reported separately to Polar meters where configured. The Billing section shows them as separate concepts; it never presents a measured minute as an invoiced charge unless a provider-confirmed transaction exists.

## Overage status
`billingUsageMonths` records measured overage spend and the optional `overageSpendingCapCents`; the spending-cap UI reads that authoritative status and writes only the cap through `POST /api/billing`. Rates and charging behavior remain configuration-dependent and unapproved (BA-03), so the UI never invents a per-minute price or an automatic charge. When usage exceeds an allowance, the app reports the measured amount and the configured status, not a guessed cost.

## Number charges
`businessNumberCharges` tracks provider rental cost per extra number with `monthlyPriceCents`, `monthsSettled` and `monthsCharged`. The first dedicated destination number is included (CD-11); carrier forwarding charges are external. Extra numbers require the configured add-on and are reported by the worker with idempotency keys. The Billing section exposes the add-on state and per-number price from the existing APIs; it does not add duplicate charges.

## Pending commercial decisions
BA-01 (plan names/prices), BA-02 (allowances), BA-03 (extra-minute behavior), BA-04 (separate usage invoice vs section), BA-05 (passed-through telephony charges) and BA-11 (PDF invoices) remain open. No implementation in this milestone assumes an answer.
