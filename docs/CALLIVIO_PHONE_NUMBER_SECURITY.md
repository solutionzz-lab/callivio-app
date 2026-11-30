# CALLIVIO AI — Phone Number Security (PROMPT 11/60)

## Tenant boundary
`phone_numbers`, `onboarding_number_claim_events`, `onboarding_phone_verifications` and `business_number_charges` are tenant tables under forced RLS keyed on `business_id = app.current_business_id()`. Dashboard routes use `operatorRoute`, which resolves the business from the session and rejects a mismatched client-supplied id. The new forwarding and activity routes filter on both number id and session business id; a foreign or missing number returns 404.

## Ownership and assignment
Number offers are HMAC-signed and bound to business, user, purpose and E.164, with a five-minute expiry. Claim reservation uses a per-business advisory lock and a unique idempotency key. Assignment goes through `PUT /api/agents/channels`, which validates the target agent belongs to the same business; the DB composite FK is a second boundary. Release only schedules reclaim through the domain service and is limited to owners/admins in the UI and by role checks in mutation paths.

## Provider security
Twilio and Telnyx credentials and webhook secrets stay server-side. Webhook signatures are validated before business resolution. The Telnyx TeXML `?key=` fallback is a documented weaker path and is not used for signed status/SMS events. Provider errors are surfaced as status fields, never as raw credentials or payload internals in the dashboard.

## Caller privacy
Inbound resolution uses the called destination number from trusted provider headers, not caller ID. Forwarding detection stores the original line only after excluding the caller, dialled number, owned numbers and the shared sender. The dashboard masks no digits by default but uses the same phone display helper as the rest of the app.

## Tests
New domain tests cover tenant miss, real forwarding detection, manual-only confirmation and inactive numbers. Existing adapter, webhook, claim, release, tenant-isolation and billing suites were re-run; see the completion report for results.
