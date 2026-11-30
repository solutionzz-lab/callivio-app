# CALLIVIO AI — Invoice Management (PROMPT 12/60)

## Source of truth
Invoices and payments are rows in `billingTransactions`, created only from verified Polar webhooks (`order`, `refund`, with provider id, status, amount, currency, description, `invoiceUrl` and `occurredAt`). CALLIVIO does not generate invoice numbers or amounts locally. Tax values are shown only if the provider supplies them; there is no invented tax field.

## API
`GET /api/billing/transactions?businessId&search&status&kind&from&to&limit&offset` requires a business admin role (`billingAccess().hasBillingManagementAccess`), scopes every query to the session's business, caps `limit` at 100, and returns `{ transactions, pagination }`. `/api/billing` still returns the most recent 20 transactions for the overview.

## UI
`/workspace/billing/invoices` renders a paginated table with search, type and status filters, date bounds, provider-hosted invoice links (`rel="noopener noreferrer"`), money formatted with `Intl` and the transaction currency, and an honest empty state. There is no local PDF download until BA-11 is approved; "download" means opening the provider's invoice URL.

## Security
Tenant RLS plus the route's business filter prevent cross-tenant retrieval. Non-admins receive 403 and see no transaction data. Invoice URLs are provider-hosted and opened in a new tab; no provider credentials are exposed.
