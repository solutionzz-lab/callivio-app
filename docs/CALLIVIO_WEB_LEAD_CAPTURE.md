# CALLIVIO AI — Web Lead Capture (PROMPT 18/60)

## Flow
The widget lead form posts name, email and phone to `/api/widget/lead` with a valid widget session. The route validates the visitor id, applies rate limits, normalizes phone numbers using the business number's country then `Accept-Language`, and calls `registerWidgetVisitor`.

## CRM reuse
`registerWidgetVisitor` locks the visitor row, matches an existing contact by **email first, then E.164 phone** within the business, and never mutates a matched contact's fields. New contacts are created through the existing CRM path and emit `contact.created`. Chats started before identification are backfilled only when they had no contact and the visitor link was established, respecting `contactLinkedAt`. Concurrent first registrations merge metadata via `onConflictDoUpdate`.

## Limitations
There is no explicit consent field in the lead request and no SMS consent is recorded on lead submission. Lead submission does not create a dedicated operator alert; the contact record and webhook are the durable effects. No marketing message is sent. No new contact is created for every chat message.
