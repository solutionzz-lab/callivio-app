# Outbound AI Calling

**Not supported in the current architecture.**

The telephony capability interfaces in `packages/providers/src/telephony/` cover number search, purchase, release, routing and inbound transfer. They contain no operation that places a new outbound call. The `outbound_call_attempts` usage kind meters transfer attempts; it is not an outbound dial adapter.

Because of this, `call_recovery.outbound_call.manage` grants no active capability and no AI callback is initiated. The dashboard offers staff callback tasks instead.

## Required work before this can exist

- An outbound dial capability on the carrier adapter, implemented and tested for both Twilio and Telnyx.
- Explicit business enablement, separate from SMS rules.
- Consent and calling-hour checks that cover the destination jurisdiction.
- Emergency and prohibited destination filtering.
- A way to bind the outbound call to the assigned AI agent and the original opportunity.
- Idempotency keys on provider calls and webhook reconciliation.
- Usage metering for actual outbound minutes.

No feature is shown in the UI until that work lands.
