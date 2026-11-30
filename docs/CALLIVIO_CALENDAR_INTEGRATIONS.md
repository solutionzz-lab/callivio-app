# CALLIVIO AI — Calendar Integrations (PROMPT 08/60)

## Verified provider capabilities
Interface: `packages/providers/src/calendar.ts:46-54`.

| Capability | Google | Cal.com | Calendly |
|---|---|---|---|
| OAuth + refresh | Yes | Yes | Yes (PKCE) |
| Busy times | Yes (events.list, fail-closed) | Yes (bookings + busy) | Yes (`user_busy_times` with buffers) |
| Create/update/cancel event | Yes | Yes | Create via booking; reschedule = cancel + book (no native update) |
| Webhook register/delete | **No** (polling only) | Yes | Yes |
| Booking-change import | No | Yes | Yes |

## Architecture
OAuth start/connect/callback routes use signed state, rate limits, session matching and `SecretBox`-encrypted tokens (`apps/admin/app/api/calendar/{google,calcom,calendly}/*`). Connections are unique per `(business, provider, external account)`. `reconcileBusinessCalendar` refreshes tokens, renews webhook leases, imports busy blocks, follows booking changes/video links and queues unsynced appointment writes. `calendar.syncAppointment` uses `FOR SHARE` plus `calendar:appointment:<id>` advisory locking. Webhooks verify HMAC signatures against encrypted secrets and use trigger allowlists.

## Source of truth
CALLIVIO appointments are authoritative for booking state; external calendars receive mirrored events and contribute busy blocks. Cal.com/Calendly booking changes can move CALLIVIO appointments through a guarded reconciliation path (savepoints, 23P01 conflict handling), not a silent overwrite.

## Limitations
Google has no push webhook or free/busy API usage; Calendly has no native reschedule; provider availability is not queried directly at booking time. Certifications and provider credentials are required; none are stored in the repository.
