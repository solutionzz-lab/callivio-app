# Inbox security

Every Inbox route uses the existing operator request guard: a signed session, the business named on this brand, and the `activity` capability. Domain code checks the role again inside the business transaction.

## Isolation

Row-level security on `inbox_conversation_states` and `inbox_conversation_events` matches `business_id` to the transaction context. Source lookups also filter by business, so a guessed UUID from another tenant returns a 404. Assignment verifies active membership in the same business.

## Sensitive content

Transcript and recording reads stay on the call detail API and follow its authorization. Internal notes stay in their own table and never join into customer messages. Audit metadata uses the central scrubber, which removes tokens, secrets and credentials.

## Communication actions

Replies continue through the SMS, Instagram and website-chat services. Those services check consent and blocked contacts before queuing a provider job. The Inbox does not expose provider credentials and does not mark a message delivered before the provider response.
