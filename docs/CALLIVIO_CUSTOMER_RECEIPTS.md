# Customer Receipts

## Current implementation

Receipt storage is not yet implemented. The `customer_payments` table has a `receipt_url` field for storing receipt links, but no receipt generation or delivery exists.

## Requirements (when implemented)

- Generate customer-facing receipts with: business identity, receipt reference, payment date, service description, appointment reference, amount paid, currency, payment status, provider reference
- Use existing storage infrastructure for receipt files
- Provide secure downloads
- Enforce tenant ownership
- Keep customer payment receipts separate from CALLIVIO subscription invoices
- Do not invent tax rates or present as legally compliant tax invoice without verification
- Avoid duplicate receipts
- Preserve receipt history

## Storage

Receipts would use the `storageObjects` table with a new purpose `"receipt"`. Currently supported purposes: `"knowledge"`, `"attachment"`, `"recording"`, `"export"`.