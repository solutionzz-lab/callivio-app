# CALLIVIO AI — Appointment Architecture (PROMPT 08/60)

## Existing model
`appointments` holds business, contact, staff, service, UTC `starts_at`/`ends_at`, business `timezone`, status, source channel, calendar sync state/external id, notes/internal notes and a revision. The GiST exclusion constraint in `0005_booking_concurrency.sql` blocks overlapping confirmed/pending/syncing appointments for the same staff member.

## Lifecycle
- `bookAppointment` → status `confirmed`, pending calendar sync, confirmation + 24h reminder notifications, outbox jobs (calendar sync, realtime, notification dispatch), audit and webhook.
- `rescheduleAppointmentInTransaction` → rechecks availability under sorted advisory locks, keeps staff when free, bumps revision, supersedes reminders, audits and notifies.
- `cancelAppointmentInTransaction` → status `canceled`, closes follow-ups, skips pending reminders, sends cancellation text when appropriate, audits and notifies.
- Notes update (`updateAppointmentNotes`) is scheduler-role gated and bumps revision.

## Added in Prompt 08
`packages/domain/src/server/appointmentStatus.ts` adds `setAppointmentStatus` for validated **manual** transitions:
- `pending`/`syncing` → `confirmed`
- `confirmed` → `completed`
- `confirmed` → `no_show`

The transition is checked inside `withBusinessTransaction` with scheduler role; cancellation is untouched; each change inserts an `audit_logs` row and a realtime outbox event. New endpoint `POST /api/appointments/[appointmentId]/status` accepts `{ status }` and returns 404 for another tenant's/missing appointment and 409 for an invalid transition. The appointment details drawer shows only the actions valid for the current status.

## Known limitations
Check-in is a separate signed-token flow, not an appointment status. No duplicate appointment action, no bulk status change, no recurring appointments.
