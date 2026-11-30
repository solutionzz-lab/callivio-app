# CALLIVIO AI — Conversation Intelligence (PROMPT 10/60)

## Summaries
`conversation.finalizeSession` generates a structured summary from the real transcript using `createCallSummarizer` (`packages/agent-core/src/callSummary.ts`), with a factual fallback when the model fails. `finalizeConversationSession` writes it once per call, guarded by `summaryGeneratedAt`, so duplicate worker deliveries cannot overwrite it. `getCallDetail` now returns the stored session summary (`kind`, `data`, `generatedAt`) alongside the factual outcome and event timeline.

The new Summary tab labels content as AI-generated and explicitly states that a summary is not proof that a booking or transfer happened. The verified outcome is shown separately from the stored appointment records.

## Factual outcomes
`resolveCallOutcome` (`packages/domain/src/server/callOutcome.ts:17`) prefers recorded booking outcomes over message-taking, summaries and dispositions. `recordCallOutcomeInTransaction` protects a `booked` outcome from downgrades. Call list and detail use this result; the appointment record remains authoritative.

## Analytics insights
`/api/analytics` supplies outcome counts (completed, transferred, live, missed), channel breakdown, per-agent call counts, daily series, average duration and exact total call seconds in the business timezone. The Call Management page uses these for its metrics and volume view. Prompt 10 adds no sentiment score, performance ranking or AI classification beyond the existing summary pipeline; uncertain or missing data stays unclassified.

## Limitations
No manual summary regeneration endpoint, no per-intent confidence storage, no summary-based analytics, and no classification used for billing or compliance decisions.
