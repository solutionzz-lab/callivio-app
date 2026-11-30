# CALLIVIO AI — Web Conversation Engine (PROMPT 18/60)

## Runtime
The same `ToolLoopAgent` used by other channels is created from the business snapshot projected for the widget key's agent. Written channels cap output at 4,000 tokens and four steps. `web_chat` capabilities include hours, services, knowledge search, message taking, availability/booking, booking requests and `requestTeamMember` when live chat is configured. Voice-only tools (`getCallerContext`, `transferCall`, OTP/PIN change verification) are not offered to web chat.

## Persistence
`getOrCreateWidgetConversation` keys on business + widget visitor + `web_chat`; idle conversations and sessions close after 24 hours. `appendMessage` stores inbound and outbound messages with `aiGenerated`, reuses an open session, emits realtime outbox events and records first-real-chat telemetry. Prompt 18 passes the visitor's `messageId` as `providerMessageId` for inbound messages so retries do not duplicate them.

## Streaming and recovery
`/api/widget/chat` streams UI messages with a 30-second limit; aborted streams save the text the visitor actually saw. `/api/widget/stream` is SSE with no message bodies and triggers a debounced history reload. `/api/widget/history` is read-only and never creates a conversation. Errors are mapped to safe visitor-facing keys; provider details never reach the browser.

## Privacy
History is limited to the last 200 messages; the agent receives a bounded recent history and the tenant-scoped snapshot. No transcript, internal note or other customer's record is exposed to a visitor.
