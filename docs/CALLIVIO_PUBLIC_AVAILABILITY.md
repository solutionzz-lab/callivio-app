# Public Availability

`/api/public-bookings/openings` calls the existing `findOpeningsInTransaction` engine with the business timezone, service duration, real opening hours, closures, staff service eligibility, existing appointments and connected calendar busy periods. No separate slot algorithm exists.

A displayed slot is not a reservation. `bookAppointment` re-reads the schedule, locks candidate staff and revalidates the time before writing the appointment. Expired or conflicting slots are rejected with a clear error.

The public API never returns staff private details, internal costs or calendar credentials.
