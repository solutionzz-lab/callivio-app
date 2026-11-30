# CALLIVIO AI — Cal.com Integration (PROMPT 17/60)

## Implemented
OAuth app with pinned scopes; event-type listing exposed as calendars; busy times from bookings and connected calendars with dedupe; booking create/reschedule/cancel; webhook registration/deletion; signed inbound webhooks with allowlisted triggers; cancellation/chained-reschedule/video-link mapping; token refresh with reconnect-required classification; encrypted credentials; warning extraction for duration/SMS/schedule mismatches.

## Limitations
A masked placeholder invitee email is used because Cal.com requires an attendee; provider pricing/plan constraints apply. No native "find available slots" API call — availability is derived from busy times plus business rules. Duplicate prevention relies on stable client event ids and webhook dedupe.

## Configuration
`CALCOM_CLIENT_ID`, `CALCOM_CLIENT_SECRET`, `CALCOM_PLACEHOLDER_EMAIL_DOMAIN` (must accept mail for MX validation). Unconfigured deployments hide the card.
