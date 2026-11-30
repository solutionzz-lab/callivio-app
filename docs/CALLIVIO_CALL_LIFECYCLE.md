# CALLIVIO AI — Call Lifecycle (PROMPT 10/60)

## Start
`startCall` (`packages/domain/src/server/voice.ts:90`) is idempotent on `(provider, providerCallId)` and returns the existing call, conversation, contact and reservation when a webhook is retried. It resolves the business from the destination number, matches or creates the contact inside the business, creates the voice conversation and session, reserves allowance, and publishes `call.started` realtime. Blocked callers are stored with `status='blocked', disposition='blocked_contact'`.

## During the call
Transcript turns are upserted by `(callId, sequence)` with a revision and plan-derived expiry (`voice.ts:219`). Transfer state changes go through `setTransferState` (`:372`) with a row lock and revision guard; only `requested`, `completed` and `failed` are written by the current code, while analytics also recognises `referred`. Twilio supports staff-first dial with `refer`; Telnyx refuses forwarding in its own way, so the two providers are not claimed equivalent.

## Completion
`completeCall` (`:261`) performs a guarded update (`endedAt IS NULL` plus optional expected provider id) so repeated terminal webhooks cannot finalize twice. It computes billable seconds, finalizes usage, queues `call.completed` and `conversation.finalizeSession` with a per-call dedupe key, and emits telemetry. The summary worker then persists a session summary once (`summaryGeneratedAt`), closes the session/conversation, records factual outcomes and queues the operator alert.

## Event ordering
Provider webhook signatures are validated (Twilio HMAC, Telnyx Ed25519). Durable idempotency comes from DB unique keys on calls, transcripts, notifications, outbox and provider events. Call-status webhooks themselves do not yet persist a `providerEvents` row or compare event timestamps, so cross-provider out-of-order handling is not claimed; the guarded completion and unique constraints prevent duplicate or stale terminal writes to the call row.

## Outcome categories used by the UI
- Missed: disposition matching miss/voicemail/busy/no_answer, or a failed status.
- AI answered: duration > 0 or completed status, excluding transfers.
- Human transferred: transferred status or transfer state referred/completed.
- Failed: failed status or disposition containing "fail".

These are SQL filters over stored fields, not AI guesses.
