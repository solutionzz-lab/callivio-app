# Voice Intelligence

Voice Intelligence is the dashboard surface at `/voice-intelligence` that helps business owners understand, evaluate, and improve their AI receptionist's performance.

## What it shows

- **Dashboard**: total calls, completed, missed/failed, transferred, average duration, evaluations completed/pending, knowledge gaps pending, and open recommendations. All metrics are computed from real call records in the selected date range.
- **Calls tab**: paginated list of calls with status, duration, evaluation status, and score. Click a call to view its evaluation.
- **Evaluation tab**: per-call quality evaluation with dimension scores (greeting, understanding, knowledge accuracy, booking quality, conversation handling, closing quality), evidence, and human review controls.
- **Knowledge gaps tab**: questions the AI could not answer confidently, with topic, evidence, occurrence count, and review status.
- **Recommendations tab**: evidence-based improvement suggestions with dismiss/address actions.

## Data sources

- `calls` table: call status, disposition, transfer state, duration
- `transcripts` table: transcript completeness
- `conversationSessions` table: summary and outcome
- `appointments` table: confirmed bookings
- `contacts` table: lead capture during calls
- `call_evaluations` table: AI-generated evaluation scores
- `call_evaluation_dimensions` table: per-dimension scores
- `knowledge_gaps` table: detected knowledge gaps
- `improvement_recommendations` table: improvement suggestions

## Processing

Call analysis runs asynchronously via the `call.analyze` job (BullMQ, default queue). It is queued after call finalization and does not block call completion. The job:
1. Loads call transcript data
2. Generates an AI summary using the existing call summarizer
3. Computes dimension scores based on available evidence
4. Persists the evaluation with dimension scores
5. Records AI generation telemetry

## Permissions

Voice Intelligence uses the `activity` capability and these fine-grained permissions:
- `voice_intelligence.view` - view dashboard
- `voice_intelligence.calls.view` - view call list
- `voice_intelligence.evaluations.view` - view evaluations
- `voice_intelligence.evaluations.review` - review/correct evaluations
- `voice_intelligence.classifications.manage` - manage knowledge gaps
- `voice_intelligence.knowledge_gaps.view` - view knowledge gaps
- `voice_intelligence.recommendations.manage` - manage recommendations
- `voice_intelligence.reports.export` - export reports

## Known limitations

- No numeric quality score is produced beyond dimension-level scores.
- Sentiment and intent analysis is not yet implemented (planned).
- No real-time analysis - processing is asynchronous.
- No cross-tenant comparison or industry benchmarks.
- Evaluation version is fixed to `voice-intelligence-v1`; rubric changes require new version.
