# Inbox lifecycle

Team metadata uses five states: open, waiting for staff, waiting for customer, resolved and archived. A new source row needs no team record; the first staff action creates one from the source.

## Allowed changes

- Open can become waiting for staff, waiting for customer, resolved or archived.
- Waiting for staff or waiting for customer can become open, resolved or archived.
- Resolved can become open or archived.
- Archived can become open.

The API refuses any other transition with `invalid_status_transition`. Repeating the current status returns the row unchanged and writes no event.

## What does not change status

A call ending does not resolve the customer's issue. Closing a browser tab, reconnecting the realtime stream and an AI reply do not resolve a conversation. Only a staff action through the state endpoint changes the team status.

Resolution sets `resolved_at`; reopening clears it. Archiving sets `archived_at`. Every manual change writes an event, an audit row and a realtime notification.
