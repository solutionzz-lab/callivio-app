# CALLIVIO AI — Widget Usage Metering (PROMPT 18/60)

## Existing metering
`/api/widget/config` exposes `getWidgetChatAllowance` (entitlement, plan, partner pool, overage). `/api/widget/chat` reserves usage before generation with `reserveWidgetChatUsageInTransaction`, source key `chat:<conversationId>`, quantity one `chat_ai_tokens` — **one measured unit per conversation**, not per message. Exhaustion returns 402 `chat_ai_limit_reached`; partner-pool overage syncs to Polar where configured.

## Telemetry
`recordAiGenerationEvent` records operation, conversation/message ids, usage, latency, streaming flag and errors to PostHog plus a unit-economics finance event. Provider cost is derived from usage, not charged per call to the customer. No secret model or provider detail reaches the browser.

## Prompt 18 change
Visitor `messageId` is now used as the inbound message's provider reference. Retried sends reuse the same stored visitor message rather than creating duplicates; generation may still run, but the conversation history is not polluted with duplicate visitor turns.

## Commercial status
No chat message limits, prices, allowances or overage rates were invented. `billing.chat_ai_tokens` is declared but historically not synced as a Polar meter in all deployments; actual charging requires explicit commercial configuration.
