# Recovery Testing

## Automated results

- `packages/domain/src/server/callRecovery.test.ts`: 11 tests passed
  - Completed and transferred calls are not missed
  - Booked and message-taking outcomes are excluded
  - Spam and blocked contacts are excluded
  - Provider failures, abandonment and failed transfers stay separate
  - Retry windows move due times to the next opening
  - Viewer, scheduler and admin permission boundaries

## Manual verification still needed

- Detection against real Twilio and Telnyx webhook dispositions
- End-to-end SMS delivery with a consenting contact
- Cross-tenant API attempts against a second business
- Worker retry after a deliberate failure
- Business-timezone boundaries for retry windows

## Checks

Full typecheck, admin lint and the production build were run after the implementation. Database migration checks require a running PostgreSQL instance.
