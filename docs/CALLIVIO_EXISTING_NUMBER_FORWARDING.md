# CALLIVIO AI — Existing-Number Forwarding (PROMPT 11/60)

## Architecture
The business keeps advertising its existing public number. Its current carrier forwards calls to a dedicated CALLIVIO destination number. CALLIVIO resolves the business from the called destination number, never from the caller's forwarded CLI, and answers with the assigned AI receptionist. The original number is not ported. Carrier forwarding charges are external to CALLIVIO (decision CD-11).

## Detection
`recordForwardedCall` (`packages/domain/src/server/callForwarding.ts:33`) inspects SIP `Diversion`/`History-Info` headers on GPT-Live and Twilio's `ForwardedFrom`, excludes the dialled number, the caller, the business's own numbers and the shared SMS sender, then records the first forwarded line per active number. It emits `voice.forwarding_detected` once and posts a notification. `confirmCallForwardingInTransaction` is the manual fallback for carriers that strip the header; it records owner confirmation but is not proof of routing.

## Wizard
1. Enter the existing business number; the UI normalizes to E.164 locally and shows the normalized value.
2. Explain that forwarding is configured with the existing carrier and may cost extra.
3. Ensure a dedicated destination number exists; if not, open the Get New Number flow.
4. Show the destination number and instruct the owner to configure forwarding with their carrier. No carrier passwords or private credentials are requested.
5. Ask the owner to place a real forwarded test call. The status becomes Connected only when `getNumberForwardingStatus` observes detection for that number. Manual confirmation is labelled `verification_pending`.

## States
`connected`, `awaiting_forwarding`, `verification_pending`, `disconnected`, `unavailable`. These are derived from real number rows and forwarding data; there is no automatic "connected" state from a button click.
