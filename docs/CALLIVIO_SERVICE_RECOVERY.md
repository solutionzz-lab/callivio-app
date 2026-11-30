# Service Recovery

A rating of 1 or 2 opens a `service_recovery_cases` row for that response. This is an internal workflow, not a customer contact.

## Statuses

`new`, `needs_review`, `assigned`, `contact_requested`, `in_progress`, `resolved`, `closed`

Staff can assign an active team member, update status and record a resolution through `PATCH /api/feedback/recovery`. Resolving or closing records a timestamp. Every change is audited.

## Limits

Nothing contacts the customer automatically. No discount, refund or goodwill credit is offered by the system. Internal notes stay private and the original feedback remains unchanged.
