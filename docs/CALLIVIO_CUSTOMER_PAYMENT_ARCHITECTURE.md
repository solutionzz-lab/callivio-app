# Customer Payment Architecture

Customer payments are completely separate from CALLIVIO SaaS subscription billing. Businesses pay 100Solutionz Lab for using CALLIVIO through Polar/Stripe Connect. Business customer payments are money a salon or spa collects from its own customers for appointments and services.

## What exists

- `customer_payments` table: payment records with provider transaction ID, amount in minor units, currency, status, payment mode, deposit info, refund tracking
- `payment_refunds` table: refund records linked to payments
- `payment_webhook_events` table: idempotent webhook event log
- `service_payment_requirements` table: per-service payment configuration (required, mode, deposit amount/percent, refundable)
- Domain service: `customerPayments.ts` with intent creation, confirmation, refund, analytics, service requirements
- API routes: `/api/customer-payments`, `/api/customer-payments/analytics`, `/api/customer-payments/settings`, `/api/customer-payments/[id]/confirm`, `/api/customer-payments/[id]/refund`
- Dashboard: `/payments` for transaction list and analytics, `/settings/payments` for service configuration

## What does not exist

- No payment provider (Stripe Payment Intents, Checkout) for business customers. The existing Stripe Connect integration is for partner-tier billing only.
- No customer-facing checkout flow. Payment intents are created but not processed by a provider.
- No receipts. No invoice generation.
- No webhook handling for customer payment events.
- No refund execution against a provider (refund records are created but not sent to a provider).

## Provider capability matrix

| Provider | SaaS billing | Customer payments | Notes |
|---|---|---|---|
| Polar | Yes | No | SaaS subscription billing only |
| Stripe Connect | Partner packages only | No | No direct customer charges |
| Stripe Payments | Not used | No | Not implemented |
| Twilio | Telephony only | No | N/A |
| Telnyx | Telephony only | No | N/A |

## Money handling

All amounts use integer minor units (cents for USD/EUR, etc.). No floating-point arithmetic. Currency stored as ISO 4217 code. Fraction digits from `currencyFractionDigits()` in shared package.

## SaaS billing separation

Customer payments are stored in separate tables (`customer_payments`, `payment_refunds`) with no foreign keys to SaaS billing tables (`billing_accounts`, `billing_transactions`). No shared payment references. Separate RBAC permissions. Separate webhook event handling.