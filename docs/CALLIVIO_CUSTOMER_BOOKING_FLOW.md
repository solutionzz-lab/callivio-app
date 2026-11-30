# Customer Booking Flow

1. Customer opens the localized booking URL for a business slug.
2. The page shows only active services with real durations and configured prices.
3. Customer selects a service, a date and an available time.
4. Customer enters name, phone, optional email and notes, then accepts the policy.
5. `POST /api/public-bookings` validates inputs, policy, notice and booking window.
6. `bookAppointment` revalidates availability, locks staff and persists the appointment.
7. Confirmation and management tokens return only after successful persistence.
8. The customer can open the confirmation page or manage the booking with the management token.

No confirmation is shown for failed or duplicate submissions. Source is recorded as `public_booking_page`.
