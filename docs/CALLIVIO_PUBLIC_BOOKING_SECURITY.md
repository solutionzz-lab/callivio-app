# Public Booking Security

- Public reads resolve the business by slug and return only configured public fields.
- All new tables carry `business_id` with forced RLS.
- Dashboard configuration permissions are enforced server-side.
- Customer tokens are random 32-byte values stored only as SHA-256 hashes; expiry and kind are validated.
- Booking creation validates names, phone, email, policy acceptance, notice and booking window.
- Availability is revalidated inside `bookAppointment` with staff locks to prevent double-booking.
- Public POST requests are rate-limited by client IP window.
- No internal IDs, provider credentials, staff emails or customer records are exposed in public responses.
- Sensitive configuration changes are audited.
