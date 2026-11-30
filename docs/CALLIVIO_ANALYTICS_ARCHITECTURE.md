# CALLIVIO AI — Analytics Architecture (PROMPT 14/60)

## Existing core preserved
`getAnalytics` (`packages/domain/src/server/analytics.ts:331`) remains the single source for call/message/appointment totals, outcome classification, channels, per-agent counts, series, average duration and `readAnalyticsResults`. It enforces tenant membership, reads the business IANA timezone and uses SQL `date_trunc` with Sunday-start weeks. Date presets and bounds live in `apps/admin/src/lib/analytics-range.ts`; all are capped and use business calendar days. Decision DB-01 ("reuse `/api/analytics`, no parallel aggregation service") was followed.

## Added in Prompt 14
- `/analytics` now renders `AnalyticsHubSurface` with tabs: Overview, Call analytics, AI performance, Appointment analytics, Customer analytics, Services analytics, Usage analytics, Insights and Reports. The existing `LiveAnalyticsSurface` is embedded as the Overview tab, so its behavior and tests are unchanged.
- `GET /api/analytics/business` supplies real CRM/appointment/service counts for the selected period, because those dimensions are not in `getAnalytics`. It is tenant-scoped and does not duplicate call metrics.
- `GET /api/analytics/export` produces audited CSV for five report types from the existing `listCalls`/`listContacts` domain services and tenant-scoped appointment queries.
- `last7` and `last90` date presets were added alongside the existing presets.

## Data flow
Selected calendar range (business timezone) → ISO bounds → `/api/analytics` + `/api/analytics/business` → KPI cards and tables. Report preview uses `/api/calls`, `/api/appointments` or `/api/contacts` with the same bounds; export uses the same filters server-side.

## Known data gaps
Calls have no `serviceId` or appointment FK, so call-to-appointment/service attribution is not available; booking conversion is deliberately not displayed. There is no stored price at booking time, so revenue is not calculated. No materialized analytics rollup or server cache is used; queries remain `force-dynamic` and React Query keeps previous data while refetching.
