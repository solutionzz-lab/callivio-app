# Appointment Deposits

## Payment structures supported

- **Fixed deposit**: A fixed amount in minor units
- **Percentage deposit**: A percentage of the service price
- **Full payment**: Full service price
- **Optional**: Customer chooses whether to pay online
- **Balance**: No deposit, balance due after service

## Calculation rules

- All amounts in minor units (integer cents)
- `depositAmountMinor` must not exceed `amountMinor`
- `depositPercent` must be 1-100
- Cannot specify both fixed amount and percentage
- Refundable status tracked per deposit configuration

## Status lifecycle

Payment and appointment statuses are separate:
- A paid appointment is not necessarily completed
- A completed appointment is not necessarily paid
- Payment status tracks: pending → requires_action → processing → authorized → paid → partially_paid → failed/canceled → refund_pending → partially_refunded → refunded → disputed