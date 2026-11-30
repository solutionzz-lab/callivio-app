# Recovery Opportunities

One `call_recovery_opportunities` row exists per call. It references the call, and optionally a CRM contact and a confirmed appointment. It never copies the call or creates a contact.

## Fields

- Business and call ID, optional contact ID and caller phone
- Category and source (`provider`, `ai`, `human`) with confidence
- Status, priority and priority reason
- Assignee, detection time, last attempt, next action and attempt count
- Optional recovered appointment ID and closed timestamp

## Statuses

`new`, `needs_review`, `callback_requested`, `scheduled`, `in_progress`, `recovered`, `unreachable`, `not_interested`, `do_not_contact`, `closed`

A new opportunity is `needs_review` until the business enables follow-up. `recovered` means a person reached the customer; `appointmentsRecovered` only counts when a confirmed appointment is linked.

## Priority

Priority comes from stored evidence. A caller-requested callback is high priority. No phone number, or no SMS consent, is stated as a reason in `priority_reason`. Staff may override priority; the override is audited.

## Unknown callers

A call with no captured phone number still creates an opportunity so the missed call is visible. Automated SMS is skipped and recorded as `unreachable` with `no_contact_detail`.
