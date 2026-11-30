# CALLIVIO AI — Agent Configuration Reference (PROMPT 06/60)

## 1. Configuration schema (existing fields)

| Field | Where saved | UI | Notes |
|---|---|---|---|
| `name` | `agents.name` | Agent identity row | Max 80 chars |
| `greeting` | `agents.greeting` | Agent identity row | Spoken greeting; capped by `AGENT_TEXT_MAX_LENGTH` |
| `voice` | `agents.voice` | Voice dialog | From `agentVoices`; invalid values fall back to `marin` |
| `transferNumber` | `agents.transfer_number` | Call handling | E.164 validated; country support checked server-side |
| `transferMode` | `agents.transfer_mode` | Call handling | Existing escalation policy |
| `appointmentChangePolicy` | `agents.appointment_change_policy` | Call handling | allow cancel/reschedule + verification mode |
| `bookingMode` | `agents.booking_mode` | Call handling | `instant` / `request` / `off` |
| staff-first fields | `agents.staff_first_*` | Staff-first section | Twilio only; plan/carrier gated |
| rules | `agent_rules` | Rules page | Per-channel, priority ordered |
| knowledge exclusions | `agent_knowledge_exclusions` | Specific knowledge page | Restricts retrieval |
| business summary/hours/services/FAQs | business + knowledge tables | Business/Knowledge pages | Shared by phone and widget |

Deprecated fields `voice_instructions`, `sms_instructions`, `chat_instructions` are no longer read or written and are not exposed.

## 2. Instruction layers

The runtime separates: platform-level instructions (`packages/agent-core/src/instructions.ts`), business facts from the snapshot, agent personality/tone, call-specific context and tool execution instructions. Business owners can change greeting, name, voice, rules, knowledge and call-handling settings; they cannot edit or override platform instructions.

## 3. Knowledge integration

`GET /api/agent` reports `hasKnowledgeSources` from active knowledge snippets/documents. The setup guide marks the knowledge step done only from that real flag. The agent never invents prices, hours or policies: missing information is handled by the existing knowledge fallback and human handoff.

## 4. Supported tools (existing, capability-driven)

`resolve_business`, hours/services lookups, knowledge search, `takeMessage`, availability check, booking, appointment lookup/cancel/reschedule with verification, keypad PIN verification, transfer call, request team member, end call. Tool availability depends on channel and business configuration; no new tool toggles were added without backend support.

## 5. Human handover

Transfer destinations are validated E.164 numbers, restricted to business owners/admins and checked for carrier support. Twilio supports staff-first ring and disaster recovery; Telnyx uses per-number FQDN connections and stored failure forwarding and does not support staff-first. Forwarding to the original forwarded public number is avoided by existing resolver logic.

## 6. Business hours

Hours and timezone come from the business record and are used by the snapshot and analytics in the business timezone. The existing business-hours section supports weekly schedules and closures; no server-timezone assumption was introduced.

## 7. Versioning

No configuration version table or diff UI exists. Saves are validated, audited through existing settings-change records where supported, and followed by snapshot refresh. A version history remains a future requirement.

## 8. Security boundaries

Every agent and tool call is tenant-scoped; `operatorRoute` checks membership and role. `requireActiveAgentInTransaction` rejects IDs from another business (404). No provider secrets reach the client. No cross-tenant data is included in the management list.
