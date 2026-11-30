# Callback Scheduling

Callback scheduling uses the existing outbox and BullMQ worker.

## Flow

1. `callRecovery.detect` creates an opportunity.
2. If rules are enabled, the call qualifies, and staff notification is on, a `callRecovery.followUp` job is queued with dedupe key `call-recovery:<id>:followup`.
3. The job re-reads the rules, checks consent and contact details, then records an attempt.
4. For SMS, the existing `sms.send` queue handles actual delivery; provider status updates the message row.
5. A scheduled callback and a completed callback are separate states. Nothing is marked recovered by a job being queued.

## Windows

`nextActionAt` waits the configured number of minutes and moves a due time to the next opening hour. The current implementation computes hours in UTC; per-business timezone conversion remains a documented gap.

## Retries and cancellation

`max_attempts` caps attempts. Attempts are recorded in `call_recovery_attempts`. A closed opportunity refuses new attempts with `opportunity_closed`. Staff can reschedule by writing `nextActionAt` through the API.

## Failure handling

A failed job records no delivery. The worker returns `skipped` rather than marking an opportunity recovered. Duplicate jobs cannot create duplicate opportunities because of the unique key.
