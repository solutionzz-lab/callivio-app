# CALLIVIO AI — Booking Security (PROMPT 08/60)

## Tenant boundaries
Services, appointments, hours, closures, staff, calendar connections and busy blocks are all in `allTenantTables`: forced RLS policies key on `business_id = app.current_business_id()` (`packages/db/migrations/0002_rls.sql:127-157`). `operatorRoute` resolves the business from the session, requires all supplied business IDs to agree, and checks brand/capability/role before the handler runs.

## New in Prompt 08
- `POST /api/appointments/[appointmentId]/status` updates only rows matching both business and appointment id; another tenant's id returns 404. It requires scheduler role and validates the transition server-side.
- `setAppointmentStatus` writes an audit row with the actor user and from/to status, plus a realtime event whose payload contains no customer data.
- Service category is a validated stable id from the shared catalog; the domain rejects arbitrary values, preventing tag injection into other systems.

## Calendar and webhook security
OAuth state is signed and single-use; tokens are encrypted with `SecretBox`; webhook signatures are verified against encrypted per-connection secrets with trigger allowlists and rate limits. Provider tokens never reach the frontend. Calendar sync uses advisory locks to avoid duplicate writes.

## Concurrency protection
Advisory locks plus the GiST exclusion constraint prevent double booking; tests assert one booking under concurrent attempts. Revision checks prevent stale delivery label updates.

## Tests
Existing tenant/concurrency/webhook suites were not modified. Prompt 08 added `serviceCategories.test.ts` and ran service/appointment UI suites; exact results are in the completion report.
