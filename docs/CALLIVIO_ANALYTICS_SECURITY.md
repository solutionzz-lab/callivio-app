# CALLIVIO AI — Analytics Security (PROMPT 14/60)

## Tenant boundary
`getAnalytics`, `getAnalyticsBusiness` data, call/contact list services and the appointment queries in the export route all run inside `withBusinessTransaction`/`operatorRoute` with the session's business id. RLS is the second boundary on `calls`, `appointments`, `contacts`, `services`, `messages` and `auditLogs`. No route accepts a report owner or target business from the request body.

## Authorization
Analytics pages require the `setup` capability by existing route mapping; call and CRM sections require `activity`. Export is an `operatorRoute` handler and writes its audit row only for users with at least the scheduler role. Report types are an allowlist.

## PII and injection
Aggregate endpoints return counts only, no contact identifiers. CSV search input is capped at 120 characters and parameterized. Cell escaping prevents spreadsheet formula injection. Provider credentials and raw message bodies stay out of analytics responses.

## Realtime and consistency
Analytics queries are `force-dynamic`; React Query keeps previous data while refetching and realtime events invalidate the cache. No claim of real-time aggregation is made — values are as fresh as the last successful query.

## Tests
Analytics calculation, range/DST, channel, route and new export-cell tests plus existing tenant suites were re-run; see the completion report for results.
