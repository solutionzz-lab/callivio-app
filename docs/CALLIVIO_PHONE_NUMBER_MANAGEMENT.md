# CALLIVIO AI — Phone Number Management (PROMPT 11/60)

## Existing model reused
`phone_numbers` (`packages/db/src/schema/index.ts:658`) holds one E.164 number per business with carrier, voice/SMS capability, status, webhook sync fields, `agentId` (not null, composite FK to the business's agents), forwarding detection/confirmation fields and reclaim scheduling. The partial unique index on `e164` for non-reclaimed rows prevents duplicate active assignments. Signed 5-minute number offers, idempotent claim tokens, advisory-locked reservation functions and the `phoneNumber.provision`/`reclaim`/`route` worker jobs already implement the lifecycle.

## Added in Prompt 11
- A business-level `/phone-numbers` section with six tabs: My Phone Numbers, Connect Existing Number, Get a New Number, Call Routing, Number Activity, Configuration.
- A searchable, paginated number table over the existing `GET /api/phone-numbers` response, plus a number detail card with real status, capabilities, price and provider reference.
- `GET /api/phone-numbers/[phoneNumberId]/forwarding` built on `callForwardingStatusInTransaction`: Connected only when a real forwarded call was detected; manual confirmation stays `verification_pending`.
- `GET /api/phone-numbers/[phoneNumberId]/activity` built from claim records and number status timestamps. No synthetic events.
- Assignment changes through the existing `PUT /api/agents/channels` endpoint; release through the existing `DELETE /api/phone-numbers` (schedules reclaim, does not delete call history).
- A guided Connect Existing Number wizard and a Get New Number flow that reuses the existing `PhoneNumberChooser`, its signed offers, and an explicit review step before any claim is submitted.

## Honest status
Provider availability, prices, forwarding detection and provisioning states all come from real backend records. No example numbers, fake availability or green health indicators are shown when detection has not happened.

## Known limitations
No per-number last-call field exists on `calls`, so the table uses forwarding detection time as the last verified inbound signal and labels it accordingly. There is no carrier invoice reference field in the telephony tables.
