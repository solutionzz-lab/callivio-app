# CALLIVIO AI — Usage Analytics (PROMPT 14/60)

## Measured usage
`/api/analytics` supplies total call seconds and average duration for the selected range. The Usage Analytics tab shows total minutes and average duration and links to `/workspace/usage`, where plan allowances, reset dates and blocked states are displayed from `/api/billing`/`/api/usage`.

## Separation of concepts
- **Measured usage** — recorded `billingUsageEvents` and call seconds.
- **Included usage** — plan allowance from billing entitlement.
- **Billable usage** — configured billable quantities; extra-minute pricing is not approved (BA-03).
- **Invoiced usage** — provider-confirmed transactions in Billing.
- **Provider infrastructure cost** — internal cost fields, never shown as customer price.

## Limitations
No historical usage trend chart or per-number/per-agent usage breakdown is shown in this milestone; the app does not mix billing meters into the analytics endpoint (DB-04/DB-07). No monetary estimate is calculated from measured minutes.
