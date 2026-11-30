# Payment Analytics

## Metrics

- **Gross volume**: Sum of amountMinor for paid/partially_paid payments
- **Refund volume**: Sum of refundedAmountMinor for all payments
- **Net collected**: Gross volume minus refund volume
- **Payment count**: Total number of payment records
- **Refund count**: Number of payments with refunds
- **Failure count**: Number of failed payments
- **By status**: Count of payments per status
- **By currency**: Count of payments per currency

## Rules

- Distinguish transaction volume from settled funds
- Do not claim payout or settlement status without provider data
- Account for refunds and partial refunds
- Avoid double-counting
- Use consistent currency aggregation (no summing different currencies without conversion)
- Respect tenant isolation
- Business customer payments are separate from CALLIVIO SaaS subscription payments