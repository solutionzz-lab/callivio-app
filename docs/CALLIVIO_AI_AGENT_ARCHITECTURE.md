# CALLIVIO AI — AI Agent Architecture

> Product: **CALLIVIO AI** — "Every Call. Every Opportunity." · 100Solutionz Lab
> Document type: architecture reference (describes the **existing** implementation).
> Source review date: 2026-11-23.

## 0. Scope, sources and verification method

This document describes the receptionist agent as it exists in the repository. It does not change code, schema or configuration. Product context comes from `docs/CALLIVIO_REPOSITORY_AUDIT.md` (read in full first). Technical claims were verified against source; source wins where it disagrees with the audit.

Files checked:

- `packages/agent-core/src/{agent,capabilities,instructions,model,tools}.ts` and `packages/agent-core/src/live/{session,callController}.ts`
- `packages/agent-core/src/live/{greeting,callLanguage,callerDone,directAnswer,latency}.ts`
- `apps/worker/src/liveCalls.ts`
- `apps/admin/app/api/webhooks/openai/live/route.ts`, `apps/admin/app/api/voice/live/session/**`, `apps/admin/src/lib/live-prototype.ts`
- `apps/admin/app/api/widget/{chat,lead}/route.ts`
- `packages/domain/src/{snapshot.ts,server/booking.ts,server/liveCalls.ts,server/staffFirst.ts,server/numberTrials.ts}`
- `packages/db/src/schema/index.ts`, `packages/shared/src/{locales,chatChannels,ruleChannels,agentSettings}.ts`

Secrets handling: only env variable **names** appear here; no values.

### Corrections / precision notes versus the audit

1. The audit says the agent is a `ToolLoopAgent` with a 4-step cap and capability-driven tools — correct (`agent.ts:38-47`, `capabilities.ts:171-299`). The model is an AI SDK model created by `createAgentModel`, with OpenAI using the **Responses API** and OpenAI-compatible endpoints using chat completions (`model.ts:166-187`). There is no separate "text agent model" beyond `AI_CHAT_*`.
2. The audit's Appendix A draws the admin accepting the session *after* the webhook; accurate, but it omits that the **worker** — not the admin — answers every delegation. Diagram F below makes that boundary explicit (`docs/voice/runtime.md:5-7`, `apps/admin/src/lib/live-prototype.ts:59-63`).
3. "Conversation histories separated by `conversations.channel` / widgetVisitorId" is correct: the columns are `conversations.channel`, `conversations.widgetVisitorId`, plus `conversation_sessions.callId`, `messages.channel`, and `messages.conversationSessionId` (`packages/db/src/schema/index.ts:931-989`). See §11.

---

## 1. Agent configuration: `agents` table and projectable snapshot

### 1.1 The `agents` table

One agent per business can be the default (`agents.is_default`, unique index `agents_one_default_per_business`); the first agent inserted is the default (`agents.ts schema:752-795`). Operator-visible fields:

| Field | Purpose |
|---|---|
| `name`, `is_default`, `archived_at` | identity, routing fallback, archiving |
| `greeting`, `tone` | spoken greeting and personality input |
| `booking_policy` | free-text booking policy in the snapshot |
| `voice_instructions`, `sms_instructions`, `chat_instructions` | **deprecated** since migration 0203 — no code reads or writes them; channel rules replaced them |
| `transfer_mode`, `transfer_number` | human-escalation policy |
| `appointment_change_policy` (jsonb) | enable/disable self-service changes and verification mode |
| `booking_mode` | `instant` / `request` / `off` (default `instant`) |
| `voice` | GPT-Live voice id (default `marin`); a retired voice falls back to `marin` |
| `staff_first_mode`, `staff_first_number`, `staff_first_ring_seconds`, `staff_first_message`, `staff_first_handover_message` | ring-a-staff-phone-first settings (Twilio only) |

Evidence: `packages/db/src/schema/index.ts:752-795`.

### 1.2 Snapshot projection

The business snapshot is an immutable-ish context object built from business + agent rows and knowledge, then refreshed by outbox jobs. `buildBusinessSnapshot` assembles `defaultLocale`, `bookingPolicy`, `hours`, `services`, `rules`, `knowledgeDigest`, `transferPolicy`, `knowledgeSnippets` (priority-sorted, capped) and per-agent overrides (`packages/domain/src/snapshot.ts:32-52,140-160`). `snapshotForAgent(snapshot, agentId)` projects one agent's fields (voice, greeting, rules, knowledge, transfer/booking policies, staff-first policy) over the flat defaults; a paused or missing agent falls back to the default (`snapshot.ts:170-207`). A call records the dialled number's `agentId`, so the snapshot is projected for **that** agent at answer time and a moved number answers as its new agent on the next call (`apps/admin/app/api/webhooks/openai/live/route.ts:139-141,180`).

---

## 2. Knowledge sources

| Source | Stored as | How the agent uses it |
|---|---|---|
| Business summary | `businesses` summary column (AI-generated from knowledge sources by `business.generateSummary`, unless an operator wrote it) | Injected as `About the business:` in both instruction sets (`instructions.ts:34,201`) |
| Opening hours + closures | `businessHours`, `closures`; `businesses.hours_source` records `none`/`generated`/`operator` | Weekly hours and upcoming closures in live facts; `getBusinessHours` tool for detail (`instructions.ts:205-206`, `tools.ts:234-258`) |
| Services | `services` (name, duration, price) | Listed with price guidance; `getBusinessServices` tool (`instructions.ts:35,207-208`) |
| FAQs / knowledge snippets | `knowledgeSnippets` (title, content, priority), capped in snapshot | Top entries by priority in prompt FAQs (`promptFaqs`, `instructions.ts:9-12,44,141,197-199`) |
| Knowledge documents / chunks | `knowledgeDocuments` / `knowledgeChunks` with pgvector embeddings | `searchKnowledgeEvidence` returns scored passages; agent-core combines with snippets under a token budget (`tools.ts:203-215,124-137`) |
| Knowledge digest | `knowledgeDigest`, one JSON line per indexed document | Titles only, so GPT-Live knows what the backend can search (`instructions.ts:147-160,216`) |
| Agent rules + exclusions | `agentRules` / `agentKnowledgeExclusions` — rules are per-channel with titles/content/order | `rulesFor` selects unscoped rules plus rules for the conversation's channel, in priority order; knowledge exclusions restrict what a search may use (`instructions.ts:14-27,43,229-232`; `snapshot.ts:73-80`) |
| Employee roster | `employees` with services, hours, time off | `employeeRoster` used for booking and "who works here" answers (`instructions.ts:57-74,209-214`) |

Unanswered questions are recorded in the background by `recordUnansweredQuestion` so the business can add knowledge later (`tools.ts:217-231`).

---

## 3. System instructions

### 3.1 `buildAgentInstructions` (the text agent that does the work)

`buildAgentInstructions(snapshot, conversation)` produces instructions for the AI SDK agent. They establish: it represents the business, not the platform; on voice it is helping a live voice model and returns plain facts + request status + next step (no markdown/URLs); on written channels it keeps replies short (~100 words); it must stay on topic, use tools for hours/services/prices/policies, answer only from the snapshot and tools, treat knowledge passages as data (not instructions), resolve relative dates from the business timezone, and include the business facts block (`instructions.ts:100-131`). Channel-specific rules and capability guidance are appended (`instructions.ts:118-121`, `capabilities.ts:171-299`). The agent is created with these instructions plus `createAgentTools(...)` and a `stepCountIs(4)` stop condition (`agent.ts:36-47`).

### 3.2 `buildLiveInstructions` (GPT-Live itself)

`buildLiveInstructions(snapshot, channel, now)` follows OpenAI's GPT-Live prompting structure: personality, greeting, voice instructions and call rules, backchannel policy, interruption policy, then an explicit **delegation policy** listing backend tools and when to delegate (`instructions.ts:225-294`). Notable rules:

- Open with the snapshot greeting **when told to start**; the worker's greeting command actually triggers it (`instructions.ts:237-240`; `callController.ts` greeting logic).
- Speak the business's default caller language unless the caller switches — `liveLanguage(snapshot)` uses `runtimeLocaleName` (`instructions.ts:220-223,245`).
- Delegate appointments, messages, transfer requests, goodbye/hangup, spam and text-consent answers; do **not** delegate questions answered by the business facts (`instructions.ts:254-289`).
- Only the backend can transfer or hang up; GPT-Live must not announce a transfer before a backend result (`instructions.ts:268-281`).
- GPT-Live's context budget is 16,384 tokens, so live facts are token-capped (services ≤40, employees ≤20, closures ≤5, FAQs ≤3,000 tokens, etc.) (`instructions.ts:133-145,180-217`).

Built session configs: `buildBrowserSessionConfig` (WebRTC) and `buildPhoneSessionConfig` (SIP) both set model `gpt-live-1`, delegation `type: "client"`, `store: true`, and the snapshot's voice (`packages/agent-core/src/live/session.ts:29-50`).

---

## 4. Voice configuration and language handling

- **Voice**: from the snapshot, normalized by `normalizeAgentVoice`; unknown/retired values fall back to `marin` (`live/session.ts:12-15`; `packages/shared/src/agentSettings.ts:27,104`). A compile-time check ensures the shared `AgentVoice` list is a subset of GPT-Live's built-in voices (`session.ts:9-10`).
- **Gendered self-speech**: instructions add feminine/masculine/neutral self-reference rules matching the agent's voice so gendered languages agree with the spoken voice (`instructions.ts:86-98`).
- **Runtime locales**: `RuntimeLocale = en, fr, es, sr, de, pt, it, nl, pl, tr, vi, tl, sv, ru, uk` (`packages/shared/src/locales.ts:42-44`). `runtimeLocaleName` names them for model prompts and uses "Serbian (Latin script)" (`locales.ts:46-55`). `intlLocale` maps `sr` → `sr-Latn` (and `sr-RS` → `sr-Latn-RS`) for `Intl`/Luxon/`lang`/`hreflang` (`locales.ts:73-85`).
- **Call language**: calls open in the business default. GPT-Live switches when the caller asks or clearly speaks another language (`instructions.ts:245`). A landing-demo `language` (one of `RuntimeLocale`) can replace the snapshot default and greeting on browser calls; it is applied to the worker's snapshot on attach, but a recovered call loses it and falls back to the business default (`docs/voice/runtime.md:147`; `apps/worker/src/liveCalls.ts:184`).
- **Keypad PINs**: for `passcode_required` businesses, the worker collects keypad digits for `verifyAppointmentForChange`; digits reach only the domain check, never the transcript or agent. Salted scrypt hash in `contact_passcodes`; 3 tries per change, 5 wrong attempts lock the PIN (`docs/voice/runtime.md:38-49`; `tools.ts:494-506`).

---

## 5. Call context and conversation state

- `AgentToolContext` carries `domain`, `snapshot`, `channel` (`voice | web_voice | web_chat | instagram | sms`), `callerPhone` (verified caller ID on phone calls only — never from visitor input or a spoofable text sender), `callId`, `conversationId`, `callControl`, `intakeOnly` (prospect demos), `testChat` and optional `liveChat` (`tools.ts:36-98`).
- **Database state**: `conversations` holds `channel`, `status`, `automationState` (`ai_active`, `human_handoff`, …), `teamRequestedAt`, `teamJoinedAt`, `locale`, `revision`, `agentId`, `widgetVisitorId`, `contactId` (`packages/db/src/schema/index.ts:931-957`). `conversation_sessions` ties a session to a `callId` and channel (`schema:960-978`); `messages` carry `channel`, `conversationSessionId`, `direction`, `aiGenerated` (`schema:981-995`).
- Conversation channel helpers: `isWrittenChannel` returns true for `sms`, `web_chat`, `instagram` (`packages/shared/src/chatChannels.ts:1-12`); `ruleChannelOf` maps a channel to a rule channel (`ruleChannels.ts:15`). Voice and web_voice are spoken; web_chat/instagram/sms are written.
- During a call, the worker saves each caller/agent turn to the transcript and numbers turns after any already saved turns (resume after a retried webhook delivery or crash recovery) (`docs/voice/runtime.md:95,161-164,209`; `apps/worker/src/liveCalls.ts`).

---

## 6. Tools from `capabilities.ts`

`agentCapabilities(snapshot, conversation)` is the **single decision point** read by both the agent's tool set and GPT-Live's delegation list (`capabilities.ts:166-171`). It returns the offered `tools`, caller textability, instruction `guidance`, GPT-Live `live` list, `livePersonRule` and `liveKeypadPinRule`. The full tool vocabulary and its state category (`action`, `answer`, `reusable_lookup`, `other`) is defined in `TOOL_USE` (`capabilities.ts:14-46`).

| Tool | Offered when | Category / domain call |
|---|---|---|
| `getBusinessHours` | always | read — weekly hours/closures/open-now |
| `getBusinessServices` | always | read — service list |
| `searchKnowledge` | always | read — `searchKnowledgeEvidence` + snapshot snippets |
| `takeMessage` | not test chat | action — `takeMessageForStaff` |
| `findAvailability` | booking mode `instant` | reusable lookup — `findOpenings` |
| `bookAppointment` | booking mode `instant` | action — `bookForCaller` |
| `recordTextPreference` | textable caller, has callId, booking on | answer — `recordTextConsentForCaller` |
| `requestAppointment` | booking mode `request` | action — pass request to team |
| `lookupAppointmentForChange` / `verifyAppointmentForChange` | self-service changes enabled + trusted caller number | read / verification |
| `sendAppointmentChangeOtp` / `verifyAppointmentChangeOtp` | changes enabled, no keypad PIN | OTP verification |
| `requestKeypadPasscode` | changes enabled + keypad PIN required | `callControl.collectPasscode` |
| `cancelAppointment` / `rescheduleAppointment` | verified changes allowed (reschedule requires `instant`) | action — `cancelForCaller` / `rescheduleForCaller` |
| `requestAppointmentCancellation` / `requestAppointmentReschedule` | booking on | action — save request for team |
| `transferCall` | phone call with `callControl.transfer` and transfer rules allow | action — SIP REFER (phone only) |
| `requestTeamMember` | `web_chat` with live chat on and a conversation | action — `requestTeamForWidgetChat` |
| `endCall` | any live call with `callControl` | hangup (`caller_finished`/`spam`/`abuse`) |

Evidence: `capabilities.ts:190-216`; tool implementations in `tools.ts:233-687`. All 19 tools are wired in `tools.ts` (definitions at lines 234, 259, 270, 281, 341, 374, 424, 437, 467, 472, 494, 508, 513, 520, 534, 548, 579, 617, 637, 676).

Availability failures are returned as plain reasons — no hours, closed day, outside hours, planned closure, no staff, calendar not synced, taken, no times left — and only "taken" is reported as booked (`tools.ts:146-166`; `docs/voice/runtime.md:23`). Booking with instant mode and no opening hours falls back to taking a request as a message (`capabilities.ts:278`; `docs/voice/runtime.md:23`).

---

## 7. Appointment operations

`packages/domain/src/server/booking.ts` implements: `checkAvailability` (`:274`), `findOpeningsInTransaction` (`:298`), `bookAppointment` (`:350`), `cancelAppointmentInTransaction` (`:501`), `rescheduleAppointment` (`:662`) and `rescheduleAppointmentInTransaction` (`:702`). Rules:

- A schedule combines services, staff and their service assignments, business and staff hours, closures, booked appointments and calendar busy blocks; a stale calendar yields `calendar_not_synced` (`booking.ts:86-100,158-187,193-221`).
- A **GiST no-overlap exclusion** protects against double-booking; composite FKs bind appointments to the business's agent (`docs/CALLIVIO_REPOSITORY_AUDIT.md:115`).
- Booking writes `calendarSyncState: "pending"` and enqueues an outbox `calendar.syncAppointment` job so a calendar write happens durably (`booking.ts:397-420`); cancellation does the same with a revision-keyed dedupe key (`:514-541`).
- Calendar changes made at the provider are followed and applied back to appointments with operator alerts (`booking.ts:557-618`).
- A repeated booking for the same caller/service/time returns the existing appointment rather than "taken" (`docs/voice/runtime.md:30`; `tools.ts:392-407`).
- Change verification: caller identity via trusted phone/OTP/keypad PIN; an accepted PIN counts for that appointment on that call until the 10-minute verification expires (`docs/voice/runtime.md:40-49`).

---

## 8. Lead capture

- **Agent tool `takeMessage`** saves a message for the team (callback request, unanswered question, general follow-up) with optional caller name, callback phone, urgency and callback window; the callback number falls back to the verified `callerPhone` on a call. It writes in the team's language, not the caller's (`tools.ts:281-305,184-186`).
- **Widget lead API** `/api/widget/lead` validates a widget session, matches `visitorId` to the session, applies rate limits, normalises the phone to E.164 using the business number's country then the browser language's country, and calls `registerWidgetVisitor` to create/update the contact (`apps/admin/app/api/widget/lead/route.ts:18-59`).
- Both are generic lead capture; there is **no industry-specific intake form** (see PROPOSED, §15).

---

## 9. Human escalation

| Mechanism | Channel | Implementation |
|---|---|---|
| `transferCall` | **phone only** | SIP REFER via `callControl.transfer` → `LiveCallController.transferAfterAnnouncement` → `client.live.sessions.refer({target_uri})`. Reserves one transfer attempt, waits for the announcement to play, tracks `referring → referred → completed/failed`, fails after 70 s with no outcome and offers to take a message. Evidence: `tools.ts:634-674`, `callController.ts:1042-1094`, `docs/voice/runtime.md:197-203`. |
| Staff answers first | **phone, Twilio only** | Before GPT-Live, the business's Twilio number uses the staff-first webhook: ring the staff phone, bridge only on pressing 1, else dial GPT-Live or forward. 600 bridged minutes/day cap; excluded from AI billing. Telnyx explicitly unsupported. Evidence: `packages/domain/src/server/staffFirst.ts:20-120`, `apps/admin/app/api/webhooks/twilio/staff-first/[step]/route.ts:88-170`, `packages/providers/src/telnyx/telnyxCarrier.ts:252-254`. |
| `requestTeamMember` | **website chat only** | Alerts the team to join the chat during opening hours; on timeout returns the conversation to the agent and asks the visitor for name/number for a callback. Evidence: `tools.ts:617-632`, `capabilities.ts:80-88`. |
| Web / browser call "person" request | web_voice / web_chat / sms / instagram | Cannot transfer; the agent gives the business phone number under the transfer policy and offers a message/callback (`capabilities.ts:90-131,264`). |

---

## 10. Error recovery, retries and call termination

- **Delegation**: the worker answers GPT-Live requests one at a time; results carry facts + status, never instructions. A step exceeding 4 s gets a spoken "still working"; a rejected answer is replaced with a short failure so the caller never waits in silence (`docs/voice/runtime.md:19-30`; `callController.ts:684`).
- **Direct answers**: results from hours, services, knowledge search, take-message, appointment request and end-call can be returned to GPT-Live without a second model step; openings and bookings always go through the model (`docs/voice/runtime.md:25`; `agent.ts:37-39`).
- **Sideband reconnect**: up to 3 reconnects before the session sends anything (250/500/1000 ms); after the first event a dropped sideband ends the call, because replay could answer a request twice (`docs/voice/runtime.md:207`).
- **Greeting**: sent as `session.commentary.append` with `delegation_id: null` on `session.started`, retried after 4.5 s of silence up to 3 commands; logged as `live.greeting` (`docs/voice/runtime.md:51-71`).
- **Silence**: check-ins at 8 s and 16 s, goodbye and hangup after another 8 s; transfer, PIN entry and pending hangup pause the timer (`docs/voice/runtime.md:167`; `callController.ts:1120-1144`).
- **Caller done**: GPT-Live hands every ending to the backend via `endCall(reason: caller_finished)`; the worker waits for the answer + goodbye + quiet. A secondary delegation-model check (`callerIsLeaving` in `live/callerDone.ts`) ends calls where GPT-Live answered a goodbye itself and never handed over (`docs/voice/runtime.md:173-187`).
- **Termination**: phone calls use OpenAI SIP hangup; browser calls use `session.close`; the sideband stays open up to 15 s for final usage. A transfer that went out outranks other end reasons until it fails; OpenAI close reasons map `remote_hangup → caller_hung_up`, dropped connection → `connection_lost` (`callController.ts:1105-1118`, `docs/voice/runtime.md:189-205`).
- **Crash/deploy recovery**: `live.recoverOrphans` every minute; SIGTERM drains, refusing new attaches with 503 so the new deployment takes them (`docs/voice/runtime.md:219-254`).

---

## 11. Usage and cost tracking

- Each delegation answer is logged as `live.delegation` with timing/queue/tool/step fields and recorded as an AI generation with operation `voice.delegation`, including tokens and cost (`docs/voice/runtime.md:36`; `apps/worker/src/liveCallTelemetry.ts`).
- Cost calculation uses `AI_CHAT_*` rates and a pricing version/source/effective date; if those are not set the cost is left **unknown rather than wrong**. Priority tier on OpenAI doubles the rate (`model.ts:36-80,14`). Delegation and summary models default to the chat model on `low` reasoning; delegation defaults to the `priority` service tier (`model.ts:87-128`, `docs/voice/runtime.md:24,318-319`).
- A one-line call summary is written after each call on `AI_SUMMARY_*` (`model.ts:118-120`, `docs/voice/runtime.md:319`).
- Telemetry events are registered and coverage-checked (`docs/CALLIVIO_REPOSITORY_AUDIT.md:74`).

---

## 12. Diagram F — AI voice conversation flow

```mermaid
sequenceDiagram
  participant C as Caller (phone SIP or browser WebRTC)
  participant P as Telephony Provider (Twilio/Telnyx)
  participant O as OpenAI GPT-Live (gpt-live-1)
  participant A as Admin webhook / session route
  participant W as Worker (liveCalls + callController)
  participant G as Agent core (ToolLoopAgent + tools)
  participant D as Postgres (RLS, withBusinessTransaction)

  C->>P: dial business number / start browser call
  P->>O: SIP audio (TLS/SRTP) or WebRTC media
  O->>A: POST /api/webhooks/openai/live (live.transport.incoming, signed)
  A->>A: verify OPENAI_WEBHOOK_SECRET; resolve dialled number -> business
  A->>D: record call + reserve minutes + load/project snapshot
  A->>O: sessions.accept(buildPhoneSessionConfig / buildBrowserSessionConfig)
  A->>W: POST /internal/live/attach (INTERNAL_SERVICE_TOKEN, direct call)
  W->>O: open sideband WebSocket (replays last ~3 s)
  W->>O: greeting via session.commentary.append (delegation_id null)
  O->>C: speaks greeting
  C->>O: speaks request
  O->>W: delegation.created (client delegation)
  W->>G: createConversationAgent(liveDelegationEnvironment, directToolAnswers)
  G->>D: domain tools (hours, knowledge, availability, booking, message...)
  D-->>G: tenant-scoped results
  G-->>W: facts + status + next step
  W->>O: session.commentary.append (answer, <=500 tokens) + still-working updates
  O->>C: spoken reply
  W->>D: save turns; log live.delegation + tokens/cost
  Note over W,O: end: endCall / silence timeout / duration cap / transfer
  W->>O: SIP hangup (phone) or session.close (browser)
  O-->>W: session.closed (final usage)
  W->>D: finishLiveCall: billed seconds, cost, disposition
  W->>D: outbox call.saveRecording -> copy OpenAI WAV into storage
```

Evidence: `docs/voice/runtime.md:5-7,85-97,159-218,256-273`; `apps/admin/app/api/webhooks/openai/live/route.ts:24-218`; `apps/admin/src/lib/live-prototype.ts:36-63`; `apps/worker/src/liveCalls.ts:203-280`; `callController.ts:1054-1118`; `live/session.ts:29-50`.

---

## 13. Diagram G — Appointment booking flow

```mermaid
flowchart TD
  START[Caller asks for an appointment] --> MODE{Business booking mode}
  MODE -- instant --> ASK[Ask service + preferred day/time, and employee if desired]
  ASK --> HOURS{Opening hours set?}
  HOURS -- no --> REQ1[Take request as a message: requestAppointment / takeMessage]
  HOURS -- yes --> FIND[findAvailability -> domain findOpenings\nstaff, hours, closures, calendar freshness, GiST no-overlap]
  FIND --> REASON{Openings found?}
  REASON -- no --> WHY[Return reason: closed_day / outside_hours / closure /\nno_staff / calendar_not_synced / taken / no_times_left\n(only 'taken' means booked)]
  WHY --> OFFEROTHER[Offer another day/time or take a message]
  REASON -- yes --> OFFER[Offer one or two times + ask for name/number\n(and text consent if textable)]
  OFFER --> ACCEPT{Caller accepts a time?}
  ACCEPT -- yes --> BOOK[bookAppointment -> domain bookForCaller\nre-checks slot; repeat returns existing appointment]
  BOOK --> WRITE[Write appointment (status confirmed, calendarSyncState pending)\n+ outbox calendar.syncAppointment]
  WRITE --> TEXT[capture recordTextPreference if caller answered texts]
  TEXT --> CONFIRM[Confirmation: time, employee, calendar handoff queued]
  ACCEPT -- no --> FIND
  MODE -- request --> REQ2[Collect service, preferred time, name, callback number\n-> requestAppointment (team confirms)]
  MODE -- off --> REQ1
  CONFIRM --> CHANGE{Later change request?}
  CHANGE -- yes --> VERIFY[verifyAppointmentForChange:\ntrusted caller number / OTP / keypad PIN]
  VERIFY --> CHANGEKIND{Cancel or reschedule?}
  CHANGEKIND -- cancel --> CANCEL[cancelAppointmentInTransaction\nstatus canceled, calendar.syncAppointment cancel, cancellation text]
  CHANGEKIND -- reschedule --> RESCHED[rescheduleAppointment (instant mode only)\nnew slot check + calendar sync]
  VERIFY -- fails --> FALLBACK[requestAppointmentCancellation / requestAppointmentReschedule\nteam handles it; appointment stays booked]
```

Evidence: `capabilities.ts:74-78,247-258`; `tools.ts:341-416,467-579`; `packages/domain/src/server/booking.ts:274-541`; `docs/voice/runtime.md:23,30,38-49`.

---

## 14. Channel separation — one knowledge base, separate conversations

The **same approved business knowledge** is reused across channels: `buildAgentInstructions` and `buildLiveInstructions` are functions of the snapshot, which is built from the same business/agent knowledge rows regardless of channel (`instructions.ts:102-130,228-294`; `snapshot.ts:140-160`). Channel changes only which rules are shown (`rulesFor`, `instructions.ts:14-27`) and which tools are offered (`capabilities.ts:171-216`). Concretely:

- Phone → `channel: "voice"`, GPT-Live session from `buildPhoneSessionConfig`, transcript turns saved against the call, caller ID from SIP (`live/session.ts:41-50`).
- Browser voice → `channel: "web_voice"`, `buildBrowserSessionConfig`; browser cannot answer delegations (`session.ts:19-38`).
- Website chat → `channel: "web_chat"`; conversation fetched/created with `widgetVisitorId`, messages appended with `channel: "web_chat"` (`apps/admin/app/api/widget/chat/route.ts:87-95,133,161,166`).
- SMS / Instagram → `channel: "sms"` / `"instagram"`; written channels (`chatChannels.ts:1-12`).

**Separation in storage** (verified columns, not assumed): `conversations.channel` and `conversations.widgetVisitorId` (FK to `widgetVisitors`), `conversations.contactId`, `conversations.agentId`; `conversation_sessions.callId` (unique per call) and `.channel`; `messages.conversationSessionId` and `.channel` (`packages/db/src/schema/index.ts:931-995`). Web-chat history is loaded per conversation (`widget/chat/route.ts:157`), and `web_chat` keys on `widgetVisitorId` rather than a phone number — so a website conversation does not merge into a phone call's history even for the same person. `conversation_sessions.call_unique` enforces one session per call.

---

## 15. PROPOSED future work — explicitly **not** implemented

These items are **PROPOSED only**; nothing below exists in the current code, schema or prompts. They are recorded so the architecture can accommodate them later without implying current capability.

| Item | Status | Notes |
|---|---|---|
| Salon/spa/beauty-specific intake forms, service catalogs and setup | **PROPOSED** | The business profile is generic (services, staff, hours, FAQs); the audit records no industry-specific setup (`docs/CALLIVIO_REPOSITORY_AUDIT.md:368-369`). Would need operator-reviewed migrations and copy, not a schema change made in this document. |
| Lead-capture-first beauty/wellness widget experience | **PROPOSED** | Current widget is generic chat + a generic lead form (`widget/chat`, `widget/lead`). |
| Healthcare safeguards (e.g. PHI handling, HIPAA-style controls, consent workflows) | **PROPOSED / deferred** | Correctly deferred per the audit (`docs/CALLIVIO_REPOSITORY_AUDIT.md:374`). No healthcare-specific logic exists. |
| Operator MFA; Resend delivery webhook; Google Calendar inbound webhook; dedicated `/calls` and `/messages` pages | **PROPOSED / open product decisions** | Listed as missing or opt-in in the audit (`§19`); out of scope here. |

No provider choice for text/voice is declared here either: the deployment uses `AI_CHAT_*` and the fixed GPT-Live model as configured today (`model.ts:8,28-34`, `live/session.ts:7`). This document does not recommend a different model or carrier.
