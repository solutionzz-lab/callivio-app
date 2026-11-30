# CALLIVIO AI — Availability Engine (PROMPT 08/60)

## Existing engine (unchanged)
`packages/domain/src/availability.ts` and `server/booking.ts` compute availability from:
- business/staff weekly hours (`business_hours`, multiple windows/day),
- dated closures (`closures`, also used for time off),
- existing appointments and `calendar_busy_blocks`,
- active staff and service assignments,
- service duration,
- business IANA timezone.

`computeAvailability`, `freeStaffSlots` and `candidateStartTimes` use Luxon wall-clock times on the local date, so DST transitions do not shift start times. `loadSchedule` and `loadBusyTimes` gather all inputs in one transaction. Calendar busy data is only trusted when fresh (≤20 minutes, ≤90-day horizon).

## Concurrency
`bookAppointment` takes `pg_advisory_xact_lock(hashtextextended(staffId,0))`, re-reads the schedule after locking, and relies on the GiST exclusion constraint as the final guard. Reschedule locks all candidate staff ids in sorted order. Two concurrent bookings for one slot produce one booking and one outbox row (tested in `reliability.integration.test.ts`).

## Prompt 08 changes
No change to the engine. Service categories and manual status transitions do not affect slot generation; completed/no_show appointments are outside the exclusion constraint's active statuses, so they do not block future slots.

## Known limitations
No per-service buffer time, lead time/minimum notice, daily caps, service-specific hours exceptions, or multi-staff resource calendar. Availability is computed locally from mirrored busy blocks rather than a live provider free/busy query.
