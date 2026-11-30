# Refund Management

## Rules

- Refunds can only be requested for paid or partially paid payments
- Refund amount must not exceed the payable amount (amount - refunded_amount)
- Duplicate refunds are prevented via idempotency keys
- Refund status: `pending`, `requires_action`, `processing`, `succeeded`, `failed`, `canceled`
- Original payment history is preserved
- Refund records are created but not executed against a provider (pending provider integration)

## Authorization

- `customer_payments.refunds.manage` permission required
- business_admin role or above
- Refund reason is required (max 255 chars)
- Internal reason is optional (max 500 chars)

## Audit

- Every refund request creates an audit log entry
- Refund events are published via realtime for dashboard updates
- Provider refund ID stored when provider confirms