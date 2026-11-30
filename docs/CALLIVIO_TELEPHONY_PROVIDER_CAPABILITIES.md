# CALLIVIO AI — Telephony Provider Capabilities (PROMPT 11/60)

Drawn from `packages/providers/src/twilio/twilioCarrier.ts`, `telnyx/telnyxCarrier.ts`, `telephony/types.ts` and `docs/CALLIVIO_TELEPHONY_ARCHITECTURE.md`.

| Capability | Twilio | Telnyx |
|---|---|---|
| Number search / monthly price / find owned | Implemented | Implemented (masked numbers filtered) |
| Purchase | Synchronous with regulatory bundle and webhook setup | Async `/number_orders`, polling, 5-day expiry, FQDN connection + requirement group |
| Release | Implemented | Number + tagged FQDN connection |
| Inbound webhook signature | HMAC with auth token or restricted key | Ed25519; TeXML fetch may use weaker `?key=` secret |
| Call status events |Implemented | Implemented |
| Route to AI | Elastic SIP trunk | Per-number FQDN to OpenAI SIP |
| Staff-first transfer | **Implemented** via multi-step TwiML | **Not implemented** — adapter throws |
| Refused-call routing | DR voice URL + fallback number | Carrier-side per-number stored forward |
| Call cost lookup | Trunk leg + child legs | Undocumented detail records, best effort |
| Generic call-control/transfer API | Not present | Not present |
| Provider invoice reference | Not stored in telephony tables | Not stored in telephony tables |

## Provider abstraction
`createTelephony` selects search/purchase carriers by country through `TELEPHONY_NUMBERS`, and `forNumber(carrier)` routes messaging, release, pricing and routing by the number's carrier. Provider payloads stay inside adapters; the dashboard sees only normalized number rows and derived status.

## Verification status
No live provider credentials were used in this milestone. Adapter suites passed with mocked provider responses; live Twilio/Telnyx number purchase and call routing still require staging validation.
