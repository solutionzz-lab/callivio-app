# Customer Payment Testing

## Automated tests

### Domain tests
- `packages/domain/src/server/customerPayments.test.ts`: 6 tests passed
  - Permission boundaries for viewer, scheduler, business_admin
  - All 7 permissions named
  - All 13 payment statuses defined
  - All 4 payment modes defined
  - All 6 refund statuses defined

### Type checks
- Full typecheck: PASS
- Domain typecheck: PASS
- Admin typecheck: PASS
- Worker typecheck: PASS
- DB typecheck: PASS

### Lint
- Admin lint: 0 errors, 27 pre-existing warnings

### Build
- Production build: exit 0

## Test coverage gaps

- Financial calculation tests (deposit, percentage, refund, balance)
- Payment processing tests (success, failure, abandoned, delayed webhook)
- Appointment integration tests
- Refund tests (unauthorized, exceed amount, duplicate)
- Webhook tests (invalid signature, duplicate, replay)
- Security tests (cross-tenant, enumeration, IDOR)
- Reporting tests (refund reflection, currency handling)

## Known limitations

- No payment provider integration (Stripe Payment Intents not implemented)
- No customer-facing checkout flow
- No receipts or invoices
- No webhook handling for customer payment events
- No refund execution against a provider
- No integration tests (require running database)