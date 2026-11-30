# CALLIVIO AI — Appointment Analytics (PROMPT 14/60)

## Source and definitions
`GET /api/analytics/business` counts appointments by stored `status`, groups them by `services.name`/`category` and by `sourceChannel`, using `createdAt` in the selected range. `getAnalytics` separately reports appointment totals bucketed by `startsAt` with previous-period comparison. Both are tenant-scoped.

No revenue is calculated: `services.priceMinor` can change after booking and is not snapshotted on the appointment, so a sum would be an estimate. `bookedValue` in `readAnalyticsResults` uses current prices and is labeled accordingly elsewhere, not presented as realized revenue here.

## Statuses
Confirmed, completed, cancelled, pending, syncing and no_show are displayed as stored. Rescheduled appointments are reflected through their current status; there is no separate stored "rescheduled" milestone in the aggregate.

## Limitations
No call-to-appointment attribution (`appointments` has no `callId`), so booking conversion from calls is not shown. No completed-attribution to AI vs staff beyond source channel, and no revenue or average-ticket metric.
