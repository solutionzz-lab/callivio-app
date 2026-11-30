# Payment Provider Capabilities

## Current implementation

The existing payment infrastructure uses:
- **Polar** for SaaS subscription billing (businesses pay CALLIVIO)
- **Stripe Connect** for partner-tier package billing (partners sell packages to businesses)

Neither supports business customer payments (salons collecting from their own customers).

## Provider capability matrix

| Capability | Polar | Stripe Connect | Stripe Payments (not implemented) |
|---|---|---|---|
| Subscription billing | Yes | Yes (partners) | Yes |
| One-time payments | No | No | Yes |
| Payment intents | No | No | Yes |
| Hosted checkout | Yes (plan purchase) | Yes (partner checkout) | Yes |
| Refunds | SaaS only | Partner only | Yes |
| Webhooks | Yes | Yes | Yes |
| Marketplace/Connect | No | Yes | Yes |
| Settlement visibility | Limited | Yes | Yes |
| Business verification | Account-level | Account-level | Account-level |

## What is needed for customer payments

A new payment provider integration supporting direct charges from business customers. Options:
1. **Stripe Payment Intents** — direct charges to customers, with hosted checkout
2. **Stripe Connect with destination charges** — route payments to business accounts

Until a provider is implemented, the domain layer and database schema are ready but no actual payment processing occurs.

## Required configuration (not yet implemented)

- Stripe API keys (secret + publishable)
- Webhook endpoint for payment events
- Business verification (Stripe Connect onboarding)
- Currency configuration per business
- Tax calculation (Stripe Tax or manual)