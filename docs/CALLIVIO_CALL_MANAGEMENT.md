# CALLIVIO AI — Call Management (PROMPT 10/60)

## Existing implementation reused
`GET /api/calls` and `listCalls` (`packages/domain/src/server/voice.ts:469`) already returned tenant-scoped call rows with search, derived outcomes, recording state and transcript preview, but had no dashboard consumer. `/inbox` remains the unified call/message list, and `live-call-detail-surface.tsx` already renders call metadata, event timeline, transcript, signed recording playback and follow-up tasks. `/api/analytics` supplies tenant- and timezone-aware call totals, outcome counts, duration and daily series.

## Added in Prompt 10
- **`/calls` Call Management page** with tabs: All Calls, Missed, AI Answered, Human Transferred, Failed, Call Analytics.
- **Server-side filters** on `listCalls`/`GET /api/calls`: `from`, `to`, `status`, `transport` (direction), `agentId`, `outcomeKind`, `category`, `sort`, plus the existing `search`, `limit`, `offset`. Categories map to real SQL conditions on status, disposition and transfer state; nothing is inferred in the browser.
- **Real metrics** from `/api/analytics`: total calls, AI-handled (completed), missed, transferred, failed from the current filtered page count, average duration and exact total call seconds added to the analytics response. Dates are computed with `analyticsPresetRange`/`analyticsRangeBounds` in the business timezone; the timezone is displayed.
- **Call history table** with search, status/direction/agent/outcome filters, sort, pagination, recording and transcript availability, and links into `/calls/[callId]`.
- **`/calls/[callId]` detail route** reusing the existing call detail surface, with a new AI summary tab and transcript search/copy.
- **CSV export** `GET /api/calls/export`, capped at 5,000 rows, audited, formula-injection safe, excluding recordings and full transcripts.

## Honest limitations
CALLIVIO stores inbound calls only; there is no outbound call direction column, so "direction" filters on transport (phone vs browser). Call-list status options are real stored values. Failed-call counts on the page come from the filtered page being viewed, not a fabricated aggregate.
