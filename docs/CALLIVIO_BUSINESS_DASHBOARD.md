# CALLIVIO AI — Business Dashboard & Overview (PROMPT 05/60)

> Product: CALLIVIO AI — "Every Call. Every Opportunity."
> Operator: 100Solutionz Lab
> Scope: overview experience built on existing tenant-scoped APIs and components. No analytics engine, schema, migration or charting dependency was introduced.

## 1. Existing dashboard functionality discovered

`apps/admin/src/components/live-overview-surface.tsx` already delivered real, tenant-scoped data:

- `/api/dashboard` (`operatorRoute` + business transaction) returns phone lines, 30-day results, monthly call buckets, recent calls, action-required follow-ups and handoffs, upcoming appointments, live-call count, first-conversation marker and phone-called flag.
- `HomePhoneCard` presents the AI receptionist/phone status with real agent and number data.
- `OverviewCallChart` renders monthly call volume from a database aggregate (`dashboardAggregatesQuery`).
- Action Required and Upcoming sections use real follow-up, handoff and appointment records, with skeletons and empty states.
- Realtime invalidation already exists through `subscribeRealtimeQuery` for call/message/appointment events.
- Billing/usage are served by `/api/billing` and `/api/usage`; full analytics by `/api/analytics` via `getAnalytics` in `packages/domain`.

Prompt 05 preserved all of these sections and added a real-data insights layer above them.

## 2. Implemented dashboard layout

`apps/admin/src/components/dashboard-insights.tsx` renders, immediately below the page title:

1. **Header** — greeting with the signed-in user's first name when `GET /api/auth/get-session` returns it, current business name, business timezone, and a date-range selector.
2. **KPI grid** — eight metric cards with tooltips and links to real detail routes where available.
3. **Three-column insight row** — AI receptionist status, call-outcome distribution, usage/subscription summary.
4. **Quick actions** — real links to agent settings, phone settings, inbox, knowledge, appointments, website widget and team.

The existing setup guide, phone card, action required, upcoming appointments, monthly chart and recent calls remain below.

## 3. KPI definitions and calculation rules

All values come from real backend responses; no placeholder numbers or fake comparisons are rendered.

| KPI | Source | Rule |
|---|---|---|
| Total calls | `GET /api/analytics` → `calls.current` | Calls in the selected range, excluding billing-excluded rows |
| AI answered | `outcomes.completed` | Calls classified as completed by the existing SQL outcome expression (provider duration > 0 or status completed) |
| Missed / unsuccessful | `outcomes.missed` | Existing outcome expression: miss/voicemail/busy/no-answer disposition, failed status, or no valid duration |
| Unique callers | not available | Shows `—` with a "not yet tracked" explanation; no client-side guess |
| Appointments booked | `appointments.current` | Appointments created in the selected range |
| Average call duration | `averageCallDurationSeconds.current` | Existing valid-call average; formatted via `Intl` |
| AI usage this month | `GET /api/usage` → `voiceSeconds.used` | Current allowance period, not the selected dashboard range; labelled clearly as monthly |
| Leads captured | not available | Shows `—` with a "not yet tracked" explanation |

Unavailable data (API error, no response) renders `—`, never `0`. Tooltips explain each metric.

## 4. Date range and timezone handling

- Presets: Today, Yesterday, Last 7 days, Last 30 days (default), This month.
- Calendar-day ranges are converted to instants with `analyticsRangeBounds` / `businessToday` in `src/lib/analytics-range.ts`, using the **business timezone** from `useActiveBusiness`. The API receives `from`/`to` ISO instants plus `granularity=day`.
- Changing the preset changes the React Query key and refetches `/api/analytics`; the backend query uses the new bounds. No client-side filtering of stale data is used.
- Usage is intentionally monthly (allowance period), not tied to the selected range, and is labelled as such.

## 5. API endpoints used

| Endpoint | Purpose | Authorization |
|---|---|---|
| `GET /api/dashboard` | Existing overview data (phone, actions, appointments, recent calls) | `operatorRoute` + tenant transaction |
| `GET /api/analytics?from&to&granularity` | KPIs, outcomes, averages and series | `operatorRoute` + `getAnalytics` with membership check |
| `GET /api/usage` | Monthly allowance usage | `operatorRoute` + tenant transaction |
| `GET /api/auth/get-session` | User name for the greeting | Better Auth session |

No new endpoint was added. All are tenant-scoped and validate the business server-side.

## 6. Charts and data visualization

- Call volume continues to use the existing `OverviewCallChart` with real monthly aggregates from `/api/dashboard`.
- Call outcomes are rendered as accessible horizontal bars from `/api/analytics` `outcomes` (completed, transferred, live, missed). Bar width is derived from real counts; the destructive colour is used only for missed calls.
- Usage percentage bar and warning badge are derived from `/api/usage`; `blocked` or ≥80% uses the destructive token.
- No fake or decorative charts were added; peak calling times are not implemented and are not shown.

## 7. Loading, error and empty states

- KPI, status, outcome and usage sections render shadcn `Skeleton` placeholders while loading.
- Failed API requests produce `—` rather than zero.
- Existing sections keep their `EmptyState`, `aria-busy` skeletons and `HiddenTextSkeleton` patterns.
- Invalid date ranges cannot be produced through the presets; the analytics API still validates them server-side.

## 8. Tenant isolation

- All data comes from endpoints that already resolve `businessId` from the session and apply `withBusinessTransaction` RLS context.
- The new component never accepts or sends a client-supplied business ID; it reads the active business from the authorised hook.
- Cross-tenant probes remain covered by the existing `replacement:*` certification scripts and analytics tests.
- Recent call/contact display continues to mask or format phone numbers through existing helpers.

## 9. Known limitations

- Dedicated search/filter/pagination for the recent-calls list is not added; the existing list links to the Inbox for full detail.
- Unique callers and leads are not tracked as separate backend metrics, so they show an honest unavailable state.
- Peak calling times are not derived in this milestone.
- The greeting falls back gracefully when the session endpoint is unavailable.
- Subscription plan name and renewal date are not shown because `/api/usage` deliberately carries no plan data; billing details remain on the Billing page.
- Comparison-with-previous-period is not rendered in the new KPI cards, although the analytics API provides it; existing 30-day results still show comparisons.
