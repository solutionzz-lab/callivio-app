# CALLIVIO AI — Appointment Reminders (PROMPT 13/60)

## Implemented behavior
`rescheduleAppointmentReminderInTransaction` (`packages/domain/src/server/notifications.ts:43`) schedules a customer reminder 24 hours before a confirmed appointment, supersedes any prior `appointment_reminder` for the same appointment, and queues `notification.dispatch` with a revision-based dedupe key. Cancellation or rescheduling updates or skips the pending reminder; `appointmentNotificationSkipReason` prevents sending when consent, reachability or channel checks fail. `heldForCall`/`releaseCallTexts` delay texts while a call is active.

## Revalidation
Before dispatch, `resolveNotificationDelivery` joins the appointment and contact in the tenant transaction and rechecks status. A cancelled or moved appointment does not receive the old reminder. Timezone comes from the appointment's IANA timezone; Luxon handles DST through the existing notification scheduling path.

## Reminder settings page
`/reminder-settings` presents the actual 24-hour behavior, channel and consent requirements, and links to notification preferences. It does not offer custom intervals or toggles, because no configurable timing policy has been approved.

## Limitations
No 2-hour/custom intervals, no per-business reminder configuration, no reminder API for manual scheduling, and no claim of delivery before a provider callback.
