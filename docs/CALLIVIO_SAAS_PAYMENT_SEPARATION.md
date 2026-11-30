# SaaS Payment Separation

## Critical distinction

CALLIVIO has two separate financial systems:

1. **CALLIVIO SaaS subscription billing** — businesses pay 100Solutionz Lab for using CALLIVIO
2. **Business customer payments** — a salon/spa collects money from its own customers for appointments/services

These systems must remain completely separate.

## Separation rules

- Customer payments are stored in separate tables (`customer_payments`, `payment_refunds`, `payment_webhook_events`, `service_payment_requirements`)
- SaaS billing uses `billing_accounts`, `billing_transactions`, `billing_usage_events`, `billing_usage_months`
- No shared payment references between the two systems
- Separate RBAC permissions (`customer_payments.*` vs `billing` capability)
- Separate webhook event handling
- Never count business customer payments as 100Solutionz Lab revenue
- Never use a customer's appointment payment to pay a business's CALLIVIO subscription automatically
- Separate reporting (customer payments dashboard vs SaaS billing dashboard)

## Architecture

- `billing_accounts` — SaaS subscription accounts (source: polar/managed)
- `customer_payments` — business customer appointment/service payments
- `billing_transactions` — SaaS order/refund records
- `payment_refunds` — business customer refund records
- `billing_usage_events` — SaaS usage metering
- `payment_webhook_events` — business customer payment webhook events

No foreign keys between customer payment tables and SaaS billing tables.