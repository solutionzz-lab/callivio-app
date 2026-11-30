# Payment Reconciliation

## Webhook event processing

Provider webhook events are stored in `payment_webhook_events` with:
- Idempotency via `(business_id, provider, provider_event_id)` unique constraint
- Status tracking: `pending`, `processed`, `skipped`, `failed`
- Error recording for failed events
- Payload storage for investigation

## Reconciliation rules

- Valid events are processed once (idempotent)
- Invalid signatures are rejected
- Out-of-order events are handled by checking current payment status
- Duplicate events are detected via unique constraint
- Replay attacks are prevented by event ID uniqueness

## Inconsistency detection

- Payment status vs appointment status mismatches are logged
- Provider transaction reference is preserved for manual reconciliation
- Amount mismatches are flagged (payment amount vs service price)

## Rules

- Never allow arbitrary client-side status updates
- Provider webhook is the source of truth for payment status
- Internal payment records are reconciled with provider events
- Manual investigation tools for authorized staff only