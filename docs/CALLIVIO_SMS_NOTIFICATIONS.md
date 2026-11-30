# CALLIVIO AI — SMS Notifications (PROMPT 13/60)

## Verified providers
Twilio and Telnyx both implement the `SmsSender` capability behind `createTelephony`; the registry routes by carrier and `TELEPHONY_*` configuration. Twilio SMS webhooks validate signatures and can reply inline; Telnyx validates Ed25519 and sends shared-sender replies through the API. Status callbacks update message and notification delivery state.

## Consent and opt-out
`classifySmsConsentUpdate` handles STOP/START/HELP and shared-sender variants, writing immutable `smsConsentEvents` and fixed compliance replies with `senderRole='compliance'`. `smsConsentOnFile`, `canTextNumber`, manual blocks and operator SMS consent (verified phone + disclosure version) gate every customer and operator text. The dashboard preferences page cannot enable SMS without verified phone, sender and consent.

## Customer messages
`notifications.ts` builds localized confirmation, reminder, cancellation, reschedule and video-link messages with a fixed STOP/HELP footer. `rescheduleAppointmentReminderInTransaction` supersedes prior reminders, dedupes outbox jobs and holds texts until an active call ends. `claimNotificationDelivery` uses a five-minute lease; `appointmentNotificationSkipReason` records consent/reach/no-email/channel skips. Delivery status comes from provider callbacks, not from queue acceptance.

## Limitations
No AI free-form SMS replies were enabled; inbound AI reply behavior is unchanged. No per-number SMS rate limiter exists; dedupe keys, leases, consent checks and uniqueness are the current controls. No new provider was introduced.
