# Customer Payment Security

## Tenant isolation

- All payment tables carry `business_id` with forced RLS
- Every query filters by the request's business
- Cross-tenant payment access is rejected

## RBAC

- `customer_payments.view` — viewer+
- `customer_payments.transactions.view` — viewer+
- `customer_payments.settings.manage` — business_admin+
- `customer_payments.refunds.manage` — business_admin+
- `customer_payments.receipts.view` — viewer+
- `customer_payments.reports.view` — business_admin+
- `customer_payments.export` — business_admin+

## Financial integrity

- All amounts in integer minor units (no floating-point)
- Amounts validated server-side
- Refunds cannot exceed payable amount
- Duplicate payments prevented via idempotency keys
- Duplicate refunds prevented via idempotency keys
- Provider webhook signature verification required (when provider is connected)
- Idempotent webhook event processing
- Audit logging for all payment mutations

## Data protection

- No raw card data stored
- Payment references are unguessable
- Credentials stored securely
- Rate limiting on payment operations
- Sensitive financial data restricted through RBAC