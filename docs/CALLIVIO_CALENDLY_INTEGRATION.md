# CALLIVIO AI — Calendly Integration (PROMPT 17/60)

## Implemented
OAuth with PKCE S256; event-type listing with blocking-question, video-only and paid-plan flags; `user_busy_times` in ≤7-day windows with buffers and overlap dedupe; booking creation via `POST /invitees`; cancellation with an own-cancel marker; webhook subscription registration/replacement; signed webhooks with ±3-minute tolerance; cancellation and successor-move mapping that ignores its own cancels; token refresh with reconnect-required and rate-limit errors.

## Limitations
No native reschedule — the adapter books the new slot then cancels the old one. Free/Basic plans cannot create bookings. Required Calendly questions or a missing details question can block automated booking and are surfaced as warnings. No live free/busy slot search API.

## Configuration
`CALENDLY_CLIENT_ID`, `CALENDLY_CLIENT_SECRET`, `CALENDLY_WEBHOOK_SIGNING_KEY`, `CALENDLY_PLACEHOLDER_EMAIL_DOMAIN`.
