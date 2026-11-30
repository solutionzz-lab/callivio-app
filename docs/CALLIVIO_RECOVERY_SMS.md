# Recovery SMS

SMS follow-up uses the existing `sms.send` job and the contact's consent record.

## When it runs

- The business rule has `enabled = true` and `follow_up_channel = sms`.
- The call qualified for recovery.
- The contact agreed to texts (`smsConsentStatus = granted`) and is not blocked.
- A phone number exists on the contact or the call.
- The attempt limit has not been reached.

If consent is missing or the number is absent, no message is queued. An `unreachable` attempt is recorded with `consent_required` or `no_contact_detail`.

## Delivery

The job records an attempt and queues `sms.send` with idempotency key `recovery-sms:<attemptId>`. Delivery is only reported after the provider updates the message row. A queued attempt is never shown as delivered.

## Templates

Businesses save versioned templates through `/api/call-recovery/templates`. A missed call does not grant marketing consent; templates are transactional acknowledgments and callback confirmations only. Customer-provided values are not interpolated into templates.
