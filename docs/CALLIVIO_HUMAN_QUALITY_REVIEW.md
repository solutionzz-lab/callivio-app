# Human Quality Review

Voice Intelligence includes a human review workflow for call evaluations.

## Review actions

Authorized staff (scheduler role or above) can:
- Review call transcripts and evaluation results
- Correct overall scores
- Add internal quality notes
- Mark evaluations as: reviewed, needs_improvement, escalated, not_applicable
- Dismiss or address improvement recommendations

## Audit trail

Every review action is recorded in `audit_logs` with:
- Actor user ID
- Event type: `voice_intelligence.evaluation.reviewed`
- Entity type: `call_evaluation`
- Entity ID: the evaluation ID
- Payload: call ID, review status, overall score, has notes

## Rules

- Reviewer identity and timestamp are recorded
- Automated results are preserved separately from human feedback
- Internal quality notes are private (not visible to customers)
- Original call transcripts are never modified
- Review actions require `voice_intelligence.evaluations.review` permission
