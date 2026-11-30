# Public Booking Architecture

Public booking reuses four existing systems: `services` for bookable offerings, `staff` and `staff_service_assignments` for eligibility, `packages/domain/src/availability.ts` plus `findOpeningsInTransaction` for slots, and `bookAppointment` for persistence, contact linking, notifications and calendar sync.

Migration 0226 adds only what the existing schema lacked: `booking_pages` for public configuration, `public_booking_tokens` for hashed customer access tokens, and `booking_events` for backend-observed outcomes.

## Flow

1. Read the business by slug and confirm the page is enabled.
2. Return only public fields and active services.
3. Ask the existing availability engine for real openings.
4. Submit through `bookAppointment` with source `public_booking_page`.
5. Issue hashed confirmation and management tokens after success.
6. Record completion, cancellation and rescheduling events.

Slots shown in the browser are never reservations. `bookAppointment` revalidates availability and locks staff before writing.
