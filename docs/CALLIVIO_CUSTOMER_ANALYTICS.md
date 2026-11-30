# CALLIVIO AI — Customer Analytics (PROMPT 14/60)

## Definitions
`GET /api/analytics/business` counts, inside the business and excluding archived contacts:
- **Total contacts**: all live contacts.
- **New contacts**: `createdAt` within the selected range.
- **Returning**: contacts with at least two calls or appointments in the business.
- **Lead stages**: grouped `contacts.leadStatus`, including `unset`.

These rules match the CRM overview and avoid double counting because each contact is counted once per metric.

## Privacy
No contact names, phones or emails are returned by the analytics endpoint; only aggregate counts. Detailed customer data remains on the tenant-scoped CRM page with its own authorization.

## Limitations
Unique callers and lead conversion rates are not reliably attributable with the current schema, so they are not displayed. No customer lifetime value, spending or revenue estimate is produced.
