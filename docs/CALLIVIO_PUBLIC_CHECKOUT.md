# Public Checkout

## Current implementation

The `customer_payments` table and domain service are ready for customer payments, but the actual provider checkout flow is not implemented. No payment provider (Stripe Payment Intents, Checkout, etc.) exists for business customer payments.

## What the schema supports

- Payment intent creation with idempotency keys
- Amount and currency tracking in minor units
- Payment mode (deposit, full_payment, balance, optional)
- Provider transaction ID storage
- Receipt URL storage
- Status tracking through the full lifecycle
- Webhook event idempotency

## What is missing

- Payment provider integration (Stripe Payment Intents / Checkout)
- Hosted checkout redirect
- Provider webhook handling for payment events
- Payment confirmation verification
- Receipt generation and delivery
- Refund execution against provider

## Integration points (ready for provider)

- `createPaymentIntent()` creates a payment record with a client secret (currently a hash)
- `confirmPayment()` verifies and marks as paid (requires provider transaction ID)
- `recordPaymentWebhookEvent()` stores provider events idempotently
- `refundPayment()` creates refund records (requires provider refund execution)

## Safety rules

- Never trust frontend payment-success callbacks
- Revalidate availability before creating appointments
- Prevent duplicate payments via idempotency keys
- Use integer minor units for all amounts
- Never store raw card data