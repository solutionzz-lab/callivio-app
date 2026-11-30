# Business Payment Settings

Payment settings are configured per service at `/settings/payments`.

## Configuration options

- **paymentRequired**: Whether online payment is required for this service
- **paymentMode**: `deposit`, `full_payment`, `balance`, or `optional`
- **depositAmountMinor**: Fixed deposit amount in minor units
- **depositPercent**: Percentage of service price (1-100)
- **depositRefundable**: Whether the deposit is refundable per cancellation policy

## Validation

- Deposit amount must not exceed the service price
- Cannot specify both deposit amount and percentage
- Deposit percent must be 1-100
- Monetary values stored as integers in minor units (no floating-point)

## Rules

- Settings are disabled by default (paymentRequired = false)
- Only business_admin or above can configure payment settings
- Changes are recorded in audit logs
- No payment is collected until a provider is connected