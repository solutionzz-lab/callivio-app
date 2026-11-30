# Inbox analytics

The Analytics tab reads counts from the current business. `/api/inbox/analytics` requires `activity` access and the `inbox.analytics.view` permission, which starts at the admin role.

## Metrics

- Total conversations: every call plus every conversation for the business.
- By channel: calls grouped by transport, chats grouped by their stored channel.
- Open: team states in open, waiting for staff or waiting for customer.
- Resolved: team states in resolved.
- Unassigned: team states without an assignee.
- Unread flags: the sum of unread counts on team states.
- Human handovers: conversations with `team_requested_at`.
- Leads: distinct contacts linked to conversations.

A call and a conversation are distinct rows, so a call with a linked conversation is not counted twice in total. Average response and resolution times are absent because the existing timestamps do not support a reliable definition.
