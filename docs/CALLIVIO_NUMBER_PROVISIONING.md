# CALLIVIO AI — Number Provisioning (PROMPT 11/60)

## Existing flow
The shared `PhoneNumberChooser` searches provider inventory through `/api/onboarding/phone-numbers`, `/api/phone-numbers/replacement` or `/api/phone-numbers/extra`. Search results are HMAC-signed 5-minute offers bound to business, user and purpose (`phoneNumbers.ts:42-63`). Claiming submits the signed token with a client idempotency key; the DB reservation function takes a per-business advisory lock and deduplicates on `(businessId, idempotencyKey)`. The worker `phoneNumber.provision` job leases a claim, finds an already-owned number or purchases one, applies carrier routing and completes provisioning. Telnyx orders are asynchronous: `NumberOrderPendingError` preserves the order id and the job polls for up to five days.

## Prompt 11 addition
The Get New Number tab explains that availability and price come from the provider, then opens the existing chooser with a required review step (`confirmClaim`). No claim token is submitted until the operator confirms the displayed number. For a priced extra number the existing explicit purchase confirmation remains in place. The UI reports `claimed` only after the claim endpoint reports a completed number; provisioning itself continues in the background. Failures and provider refusals remain visible.

## Guardrails
- No hardcoded or cached available numbers.
- No silent purchase.
- No provider credentials in the browser.
- Duplicate requests are prevented by signed offers and idempotency keys.
- Pending orders stay pending until the provider reports a real status.

## Limitations
Country availability and regulatory requirements come from the configured provider and the business's verified phone country. No new number purchase was performed during development or tests; provider integration has not been validated against a live account in this milestone.
