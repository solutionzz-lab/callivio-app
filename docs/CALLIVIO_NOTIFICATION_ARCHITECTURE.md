# CALLIVIO AI — Notification Architecture (PROMPT 13/60)

## Three distinct systems preserved
1. **Dashboard bell** — `businessNotifications` + per-user `businessNotificationReads`. Business-scoped rows with dedupe keys, resolved/expiry flags, capability/role rules (`BUSINESS_NOTIFICATION_RULES`) and user read state. `postBusinessNotificationInTransaction` uses a savepoint so a bell failure never rolls back the producer.
2. **Customer notifications** — `notifications` rows for appointment confirmation, reminders, cancellation, reschedule and video-link updates, with unique `(business,kind,relatedId)` and queued `notification.dispatch` jobs.
3. **Operator alerts** — `operatorNotificationPreferences` and `operatorNotificationDeliveries` with per-user email/SMS event choices, consent state and 30-day delivery retention.

## Added in Prompt 13
- `/notifications` full notification center over the existing bell API: status and category filters, read/unread state, mark-all, links to related records and honest empty/error states.
- `/communication-log` with a new tenant-scoped `GET /api/communication-log`: real message rows with search, channel/status/direction/date filters and pagination. Message bodies are returned only to admins.
- `/message-templates` read-only view of supported variables and previews with sample placeholders. No message is sent and no provider-required text is editable.
- `/reminder-settings` read-only view of the real 24-hour reminder behavior and consent rules.
- Settings menu entries and capability mappings for all four new pages.

## Event mapping
Existing domain writes remain authoritative: call completion/failure, transfer failure, voicemail, appointment booked/cancelled/rescheduled, number provisioning/forwarding, billing events and knowledge failures post bell notifications through `postBusinessNotificationInTransaction` with dedupe keys. No synthetic events were added.

## Known limitations
The bell API keeps all open actions plus only the newest 30 updates; notification history is therefore intentionally bounded. Custom reminder intervals, editable templates and message-template APIs are not implemented.
