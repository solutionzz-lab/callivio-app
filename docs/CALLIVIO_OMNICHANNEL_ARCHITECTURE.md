# Omnichannel architecture

CALLIVIO AI keeps one source of truth per channel. The Inbox reads those sources and adds a small table of team metadata. It does not copy messages, transcripts or contacts into a second store.

## Channel capability matrix

| Channel | State | Where records live | Staff reply | Real-time | Usage |
|---|---|---|---|---|---|
| Voice phone call | Implemented | `calls`, `transcripts`, `conversation_sessions` | Follow-up work in the Inbox; no text reply | `call.started`, `call.updated`, `call.completed` | `voice_seconds` |
| Web voice call | Implemented | `calls` with `transport='web_voice'` | None | Same call events | Web-voice reservation |
| Website chat | Implemented | `conversations`, `messages`, `widget_visitors` | `POST /api/messages`, human takeover | `message.upserted`, `conversation.updated` | `chat_ai_tokens` |
| SMS | Implemented, carrier setup required | `conversations.channel='sms'`, `messages` | `POST /api/messages`, consent checked | `message.upserted`, `message.deliveryUpdated` | `chat_ai_tokens` daily |
| Instagram | Implemented, Meta app required | `conversations.channel='instagram'` | `POST /api/messages`, Meta token required | `message.upserted` | `chat_ai_tokens` |
| Email | Outbound notifications only | `notifications`, `operator_notification_deliveries` | None | No Inbox event | Not metered |
| WhatsApp | Not implemented | No table or adapter | None | None | None |

## Shape of the integration

`/api/inbox` merges calls and conversations in one query, newest first, with a stable cursor. When a team filter is present, the query reads `inbox_conversation_states` first and uses its source references to limit each side before pagination.

Staff actions go through `/api/inbox/state`, `/api/inbox/notes`, `/api/inbox/context`, `/api/inbox/assistance` and `/api/inbox/analytics`. Every route uses `operatorRoute`, which checks the session, the business on the request's brand and the `activity` capability. Domain code checks the role and writes an audit row.

## Provider boundaries

Carrier and Meta credentials stay in the existing adapters. The Inbox never reads provider secrets and does not report a message as delivered until the provider response updates the message row.
