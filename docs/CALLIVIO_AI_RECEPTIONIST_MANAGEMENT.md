# CALLIVIO AI — AI Receptionist Management (PROMPT 06/60)

> Product: CALLIVIO AI — 100Solutionz Lab
> Scope: management experience built on the existing agent model and APIs. No agent model, voice architecture, provider, schema or Git remote was changed.

## 1. Existing agent architecture discovered

- One agent per business can be the default (`agents.is_default`, unique index). Agents are archived, not deleted (`archiveAgent`), so history keeps their name.
- `listAgents` reads active agents plus channel counts and entitlement-based `paused` state in one transaction; `getAgent`, `createAgent`, `archiveAgent`, `setDefaultAgent` are domain functions behind `operatorRoute` APIs.
- `PATCH /api/agents/[agentId]` validates changes through `readAgentSettingsChange` / `saveAgentSettingsInTransaction` and refreshes snapshots.
- `GET /api/agent` returns the business plus one agent profile, knowledge-source status and staff-first availability.
- Voices come from `agentVoices` in `packages/shared`, and real preview MP3s exist under `apps/admin/public/voice-previews/<locale>/<voice>.mp3`. No voice id is hardcoded in the UI.
- Test playground already exists: `/api/agent/test-chat` (AI SDK chat) and `/api/agent/test-window` plus `TestWindow` with a TEST MODE indicator and optional browser voice call. It does not place customer calls, send real SMS or create real bookings.
- Tools are capability-driven in `packages/agent-core/src/capabilities.ts`: business info, knowledge search, messages, availability, booking, appointment changes, transfer and call end.

## 2. Management pages implemented / preserved

- `/agents` (`AgentsPage`) now shows, for each real agent: name, default/paused badges, channel counts, **voice**, **language**, **last updated**, **last successful call**, and actions to configure, test and upgrade when paused.
- `/agents/[agentId]` (`AgentSettingsPage`) now starts with a **Receptionist setup** guide: seven real links through basic information, personality/communication, voice/language, greeting, business knowledge, call handling and testing. Each row derives its done state from saved backend settings, not local guesses.
- `/agents/[agentId]/rules`, `/knowledge`, `/channels`, `/channels/phone`, `/channels/widget` remain the real implementation of those steps.
- `AddAgentDialog` creates a real agent by copying the default agent's settings; no fake creation.

## 3. Backend change

`listAgents` now includes `voice`, `greeting` and `lastCallAt` in the same tenant-scoped transaction, using one grouped `max(calls.started_at)` query for completed calls. This avoids N+1 requests from the management list. No table, migration or relationship changed.

## 4. Lifecycle and activation

The existing lifecycle is **draft-like configuration → active, with plan-driven `paused` state and archival**. There is no manual DRAFT/ACTIVE enum or activation endpoint; adding one would be a real schema/API change. Therefore Prompt 06 does not show a fake Activate/Deactivate switch. Readiness is communicated from real saved state (setup guide, paused badge, channel counts).

## 5. Validation and safety

- Business association is resolved server-side by `operatorRoute` and `withBusinessTransaction`; frontend `businessId` is only a query parameter to authorised endpoints.
- Transfer numbers are validated in E.164 with `PhoneInput` and `resolveTransferNumberForSave`; unsupported countries are rejected by the backend (`transfer_country_unsupported`).
- Staff-first options are only offered when the carrier and plan allow them (`staffFirstBlock`).
- Snapshot refresh is enqueued on settings and channel changes, so a running call is not silently corrupted by a configuration write.
- Provider credentials are never sent to the browser.

## 6. Known limitations

- Tone/personality preset, separate after-hours greeting, speaking-style/speed controls, custom instruction field, version history and manual activation are not exposed by the current backend and are not faked here.
- `voice` and `greeting` are real columns; language comes from the business locale, not a per-agent override field.
- Last successful call uses completed calls only.
- Test mode is a real text/voice sandbox; it does not simulate a real customer call.
