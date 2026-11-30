# Recovery Analytics

Metrics come from `call_recovery_opportunities` and `call_recovery_attempts` over the selected window.

| Metric | Definition |
|---|---|
| Missed calls | Opportunities with `detected_at` in the window. One per call. |
| Awaiting callback | Status `new`, `needs_review` or `callback_requested`. |
| Scheduled | Status `scheduled`. A job may exist; no claim of completion. |
| Completed callbacks | Opportunities with at least one attempt and status `recovered` or `not_interested`. |
| Recovered | Status `recovered`. A person reached the customer. |
| Unreachable | Status `unreachable`. Consent or contact detail blocked an attempt. |
| Appointments recovered | Opportunities with a linked confirmed appointment. |
| By category | Count of opportunities per detection category. |
| By channel | Attempts whose provider status is `delivered` or `reached`, per channel. |

Scheduled, attempted, reached and recovered are deliberately separate. No revenue is reported because no confirmed revenue record is linked to recovery.

## Boundaries

Both endpoints use `from` and `to` datetimes and the business's own records. Only one tenant's rows are read; RLS and the business filter both apply.
