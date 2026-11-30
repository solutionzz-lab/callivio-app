# CALLIVIO AI — Call Analytics (PROMPT 14/60)

## Metric definitions (from `getAnalytics`)
- **Total calls**: non-billing-excluded calls with `startedAt` in the selected window.
- **Completed / AI handled**: disposition/duration classification returns `completed` (provider duration > 0 or status completed, excluding non-billable dispositions and billing-excluded calls). Short calls below the billable minimum are excluded from "handled" eligibility.
- **Missed**: disposition matching miss/voicemail/busy/no_answer, status containing failed, or fallback when no duration is known.
- **Transferred**: `status='transferred'` or `transferState in ('referred','completed')`.
- **Live**: open call within the provider's max duration plus a one-minute grace period.
- **Average call duration**: SQL average over ended calls in the window, using provider duration when present.
- **Total minutes**: derived in the API from the exact call-seconds total; displayed rounded to whole minutes.

Outcomes are mutually exclusive in the SQL `CASE` expression. Percentages use `analyticsPercent`, which returns `null` (shown as `—`) when the denominator is zero.

## Filters
The Call analytics tab uses the shared date preset and the existing `/api/analytics` series/outcomes. The Calls section (`/calls`) provides server-side search, status, direction, agent, outcome and date filters for row-level inspection and audited CSV export.

## Limitations
No per-hour or day-of-week chart is presented because the full distribution would require loading all call rows into the browser; the daily series in `/api/analytics` is used instead. Calls are not linked to services or appointments, so no call-level booking conversion is claimed.
