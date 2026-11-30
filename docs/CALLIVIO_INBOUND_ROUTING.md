# CALLIVIO AI — Inbound Routing (PROMPT 11/60)

## Resolution
Every supported carrier webhook validates its request first: Twilio HMAC (`twilio/webhookSecurity.ts`), Telnyx Ed25519 over `timestamp|rawBody` with a 300-second tolerance, with a documented URL-secret fallback for unsigned TeXML fetches. The called destination number is taken from `To`/`Called` or ordered SIP headers (`Diversion`, `History-Info`, `P-Called-Party-ID`), normalized, then resolved by `app.resolve_business_by_phone` inside the business transaction. The Telnyx SIP path can fall back to `app.resolve_phone_by_carrier_connection('telnyx', X-Telnyx-Connection-id)`, which is documented as untested against a real carrier call.

Unknown, inactive or unassigned numbers are never routed to another business: the webhook returns a safe busy/unavailable provider response and the call is not associated with a tenant.

## Agent assignment
`phone_numbers.agent_id` is not null and has a composite `(business_id, agent_id)` FK. The Call Routing tab changes the assignment only through `PUT /api/agents/channels`, which validates the agent belongs to the same business and refreshes the snapshot/route via the existing `enqueueNumberAgentChange` path. Concurrent reassignment is serialized by domain/DB constraints; the UI does not duplicate that logic.

## Provider differences
Twilio routes to an Elastic SIP trunk, a voice fallback URL, or Twilio-only staff-first TwiML. Telnyx routes to a per-number FQDN connection with translated number and stores a carrier-side refused-call forward; `routeNumber` throws for `staff_first` on Telnyx. The UI states this difference instead of offering an unsupported toggle.

## Loop protection
Human escalation uses verified staff destination numbers from the existing agent/staff-first configuration. Forwarding back to the original public number is not offered, avoiding a carrier forwarding loop.
