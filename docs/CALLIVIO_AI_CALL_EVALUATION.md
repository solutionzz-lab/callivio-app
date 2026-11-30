# AI Call Evaluation

Voice Intelligence evaluates calls asynchronously via the `call.analyze` background job.

## Processing lifecycle

1. Call ends and finalization job runs (`conversation.finalizeSession`)
2. `call.analyze` job is queued (default queue, 5 retries with exponential backoff)
3. Job retrieves call transcript and summary data
4. AI generates a summary using the existing call summarizer (gpt-6-luna, low reasoning)
5. Dimension scores are computed from available evidence
6. Evaluation is persisted to `call_evaluations` and `call_evaluation_dimensions`
7. AI generation telemetry is recorded
8. Dashboard views become available

## Idempotency

- Evaluations are keyed by `(call_id, evaluation_version)` with a unique constraint.
- A completed evaluation is not overwritten by re-running the same job.
- Failed evaluations record the error in `processing_error`.

## Partial transcripts

- Calls with fewer than 15 caller characters are skipped (no summarizable content).
- Missing evidence is marked as unavailable, not as a failure.
- Transcript completeness is tracked (final vs non-final segments).

## Human review

Authorized staff can:
- Review call transcripts and evaluation results
- Correct overall scores
- Add internal quality notes
- Mark evaluations as reviewed, needs_improvement, escalated, or not_applicable
- Reviewer identity and timestamp are recorded
- Automated results are preserved separately from human feedback
