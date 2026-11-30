# Conversation model

The Inbox unifies records by reference. A call or a conversation remains the source of truth for customer content; the team metadata table references it.

## Shared fields

`inbox_conversation_states` holds one row per `call:<id>` or `conversation:<id>` key. A row carries `businessId`, the channel, the source reference, status, assignee, unread count, priority, resolution and archive timestamps, last activity and metadata. Unique and partial indexes keep the source mapping and the common filters efficient.

The source key is validated before any write. A request that names a conversation or call from another business fails in the domain layer because the source lookup runs inside the business transaction.

## Fields kept in the source tables

Messages, transcripts, call disposition, summaries, intents, contact details and appointments stay where they are. The Inbox reads them through the existing domain services. `listInboxItems` adds status, assignee, unread count and priority from team metadata when it builds each row.

## Data rules

The Inbox does not create a contact to make a list row look complete. A row without a CRM link shows that the contact is missing. Notes live in `inbox_conversation_events` and never join into a customer-facing transcript.
