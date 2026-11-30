# Missed Call Detection

Detection runs in the `callRecovery.detect` job, enqueued when `completeCall` persists the call. It reads the provider's status and disposition and writes a classification next to the call, never into it.

## Rules

- A call with status `completed` is not missed, however the caller ended it.
- A transferred call is not missed unless `transfer_state = failed`.
- A call with a booked or message-taking outcome is not missed.
- Spam, abuse and blocked contacts are excluded.
- `no_answer`, `miss`, `voicemail` → `no_answer`
- `busy` → `busy`
- `abandon`, `hung_up` → `abandoned`
- `connection_lost`, `session_expired`, `service_restart` → `provider_failure`
- `setup_failed`, `content_blocked` → `ai_failed`
- No provider duration and no media → `disconnected_before_response`
- Anything else → `unknown`, with low confidence and `ai` source

A failed transfer is its own category and is not blamed on the AI.

## Idempotency and delayed events

The unique key is `(business_id, call_id)`. A second detection updates the classification if it changed and does not create another opportunity. Jobs carry a dedupe key of `call-recovery:<callId>:detect`.

## Manual correction

A scheduler can change an opportunity's status and priority through the API. Corrections are recorded in `audit_logs`, and the original call row is untouched.

## Provider differences

Twilio and Telnyx do not expose identical dispositions. Detection uses the normalized `calls.disposition`, so an unrecognized provider value lands in `unknown` instead of being guessed.
