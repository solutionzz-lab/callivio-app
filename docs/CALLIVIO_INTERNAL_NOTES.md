# Internal notes

Internal notes are staff-only conversation events. They never enter `messages`, `transcripts` or any customer response.

## Writing and reading

`POST /api/inbox/notes` accepts one source and a note of 1 to 5000 characters. The domain checks the `scheduler` role, creates the team record when needed, stores the note with the actor, and writes an audit row without the note body. `GET /api/inbox/notes` returns the newest 200 events for that source.

The Inbox shows notes on a separate tab with a reminder that only the team sees them. When someone else is assigned, the bell posts an `inbox_note` item for that person.

## Why the separate table matters

Website visitors fetch messages through the widget API, and call exports read transcripts. Neither path queries `inbox_conversation_events`, so adding a note cannot leak into either.
