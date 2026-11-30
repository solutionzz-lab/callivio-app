# CALLIVIO AI — Booking AI Integration (PROMPT 08/60)

## Existing tools
`packages/agent-core/src/tools.ts` registers `getBusinessServices`, `findAvailability`, `bookAppointment`, `lookupAppointmentForChange`, `verifyAppointmentForChange`, `cancelAppointment`, `rescheduleAppointment`, request fallbacks, `takeMessage` and transfer tools. Capabilities are decided from the snapshot's `bookingMode` (`instant`/`request`/`off`), appointment-change policy and channel; demos/test chats force booking off.

## Contracts and safety
- Every tool call passes the snapshot's `businessId` into domain functions that use `withBusinessTransaction` and membership/ownership checks.
- `bookAppointment` parses the caller's local date/time in the **business timezone** and passes the trusted caller phone/call id from the session; it cannot choose another business.
- Availability comes from `findOpeningsInTransaction`; a slot shown earlier is revalidated under locks at booking time.
- Cancel/reschedule require a verification id and final confirmation plus the caller's own phone.
- The agent never receives unrestricted DB access or provider credentials; retrieved knowledge is data, not instructions.

## Conversational rules already enforced
No invented prices (services come from the catalog), no invented availability (openings come from the engine), no false confirmation (only the backend booking result is reported), clarification/fallback handled by the existing instruction set and request tools.

## Prompt 08 impact
Service categories are inert metadata for the AI (no tool contract change). Manual `completed`/`no_show` status transitions are operator-only; the AI cannot call them.

## Limitations
No agent-facing "service categories" filter, no price-range narration rules beyond existing formatting, and no ability for the AI to propose arbitrary custom durations.
