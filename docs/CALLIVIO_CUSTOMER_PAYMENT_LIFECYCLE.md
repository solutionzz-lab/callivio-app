# Customer Payment Lifecycle

## Payment statuses

`not_required`, `pending`, `requires_action`, `processing`, `authorized`, `paid`, `partially_paid`, `failed`, `canceled`, `refund_pending`, `partially_refunded`, `refunded`, `disputed`

## Status transitions

- `pending` → `requires_action` (customer action needed)
- `pending` → `processing` (payment in progress)
- `processing` → `authorized` (funds authorized)
- `authorized` → `paid` (funds captured)
- `paid` → `partially_refunded` (partial refund processed)
- `paid` → `refunded` (full refund processed)
- Any → `failed` (payment declined)
- Any → `canceled` (payment canceled)
- `paid` → `disputed` (chargeback received)

## Rules

- Status changes are server-side only
- Client-side status updates are never allowed
- Provider webhook events drive status transitions
- Idempotent event processing prevents duplicate updates
- Payment status is separate from appointment status

## Refund statuses

`pending`, `requires_action`, `processing`, `succeeded`, `failed`, `canceled`