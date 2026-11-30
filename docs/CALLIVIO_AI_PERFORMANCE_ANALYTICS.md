# CALLIVIO AI — AI Performance Analytics (PROMPT 14/60)

## What is measured
`summarizeAnalyticsAgents` returns every active agent plus archived agents with activity, with call and chat counts in the selected period. The AI Performance tab shows those real per-agent counts and the business-wide outcome counts (completed, transferred, missed) from `/api/analytics`.

## Definitions
- **Calls handled**: calls attributed to the agent in `calls.agentId` within the window.
- **Transfers**: verified transfer state from call records, not the fact that the AI requested a transfer.
- **Unresolved**: calls classified `missed` or with no completed outcome.
- **Confirmed bookings**: not attributed per agent in the current schema; the UI does not show a per-agent booking count.

## Deliberate omissions
No AI quality score, sentiment score, model-latency ranking or token-cost ranking is presented. A transcription confidence field exists on transcript segments but is speech-recognition confidence, not answer quality, and is not used as a performance metric. AI-generated booking statements are never counted as confirmed appointments; only appointment records are authoritative.

## Limitations
Per-agent transfers and failures would require additional per-agent outcome aggregation; the current tab states this explicitly instead of estimating.
