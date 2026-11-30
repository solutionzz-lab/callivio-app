# CALLIVIO AI — Integrations Hub (PROMPT 17/60)

## Existing integration surfaces
Calendar connect cards live at `/business/integrations`, API keys and OAuth grants at `/workspace/api-keys`, webhook management at `/workspace/webhooks`, Instagram on each agent's Channels page. No consolidated hub, overview metrics, health panel or integration-wide activity feed existed.

## Added in Prompt 17
- `/integrations` Integrations Hub with categories, KPI cards, real provider cards, health panel and integration activity feed. All statuses come from backend data.
- `GET /api/integrations/health`: local, non-blocking health derived from stored calendar connections, webhook failure counters, active phone numbers, billing state and API keys. It makes **no provider API calls** and explicitly says so.
- Hub cards link to the existing real management pages. WhatsApp is shown as unavailable with no connect action.

## Capability matrix (from source audit)
| Integration | Status | Notes |
|---|---|---|
| Google Calendar | Partially implemented | OAuth/CRUD/busy times yes; no webhook or booking-change reconciliation; credential-gated |
| Cal.com | Fully implemented (credential-gated) | OAuth, event types, busy, book/reschedule/cancel, webhooks, change import |
| Calendly | Fully implemented (credential-gated) | OAuth+PKCE, busy, create/cancel, webhooks; no native reschedule; paid plan required |
| Twilio / Telnyx | Fully implemented (credential-gated) | Telephony, SMS,Verify, number lifecycle; Telnyx staff-first unsupported |
| Polar billing | Fully implemented (credential-gated) | Checkout, portal, webhooks, metered usage |
| SMTP email / SMS | Fully implemented (credential-gated) | Transactional only; deployment credentials required |
| Instagram | Fully implemented (credential-gated) | Encrypted token, signed state, agent Channels UI |
| Zapier | Fully implemented (external, credential-gated) | Outside pnpm workspace, v1 API only, private invite |
| MCP | Fully implemented | OAuth 2.1 grants, consent, scoped tools, grant revocation |
| API keys | Fully implemented | Hashed/peppered, scopes, one-time display, revocation, audit |
| Webhooks | Fully implemented | Signed, SSRF-guarded, bounded retries, delivery history |
| WhatsApp | Not implemented | No adapter, schema, route or env config |

## Not claimed
No fake connection success, no simulated sync, no live provider health probe, no unsolicited test message, and no new provider integration.
