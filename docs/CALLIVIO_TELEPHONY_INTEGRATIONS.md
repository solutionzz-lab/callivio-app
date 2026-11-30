# CALLIVIO AI — Telephony Integrations (PROMPT 17/60)

## Architecture
Carrier capabilities (number inventory, routing, SMS, verification, lookup, cost) live behind `packages/providers/src/telephony/types.ts`; `createTelephony` routes by `TELEPHONY_*` settings and country. Every active destination number maps to one business and an authorized agent. Inbound webhooks resolve the business from the called number with signature validation; forwarding detection uses trusted provider headers.

## Provider differences
- **Twilio**: staff-first dialing via TwiML `<Refer>`; SIP trunk routing; Verify and Lookup.
- **Telnyx**: per-number FQDN connection with translated number and TeXML refused-call forward; no staff-first answering; Ed25519 webhooks; asynchronous number orders.

## Hub behavior
The Integrations Hub shows local active-number counts and derived telephony health. It does not expose carrier tokens, change provider selection, or move provisioning into the browser. Number management stays on `/phone-numbers`.

## Configuration
`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, registration/address variables; `TELNYX_API_KEY`, SIP/FQDN, outbound profile, TeXML app and messaging profile variables.
