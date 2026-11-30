# Inbox assignment

A scheduler can assign, reassign or unassign a call or conversation. The picker lists active members of the current business from `/api/inbox/staff`.

## Server rules

`PATCH /api/inbox/state` accepts exactly one source, a conversation or a call, plus the change. The domain checks the role, verifies that the assignee has an active membership in the same business, and refuses an unknown source. Cross-business assignment therefore fails before any row changes.

Each change writes an event with the actor and timestamp, an audit row with the source key and the new assignment, and a realtime notification. When the assignee is someone else, the existing notification bell posts an `inbox_assignment` item addressed to that person.

## Visibility

Rows show the assignee next to the channel. The assignee filter is server-side and uses the indexed `assignee_user_id` column. Revoked members disappear from the picker because the staff query only returns active memberships.
