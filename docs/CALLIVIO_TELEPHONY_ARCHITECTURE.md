# CALLIVIO AI — Telephony Architecture

> Product: **CALLIVIO AI** — "Every Call. Every Opportunity." · 100Solutionz Lab
> Document type: architecture reference (describes the **existing** implementation).
> Audit date of the source review: 2026-11-23.

## 0. Scope, sources and verification method

This document describes how telephony works in the repository today. It does **not** select a carrier, propose a migration, or change any code. Product context comes from `docs/CALLIVIO_REPOSITORY_AUDIT.md` (read in full before this document). Every technical claim below was checked against source, and the source wins where it disagrees with the audit.

Files checked:

- `docs/voice/runtime.md` (the operational source of truth for the phone path)
- `packages/providers/src/telephony/{types,registry,config,index}.ts`
- `packages/providers/src/twilio/**` and `packages/providers/src/telnyx/**`
- `apps/admin/app/api/webhooks/{openai/live,twilio/voice,twilio/staff-first/[step],telnyx/voice}/route.ts`
- `apps/admin/src/lib/live-prototype.ts`, `apps/worker/src/liveCalls.ts`
- `packages/domain/src/server/{booking,liveCalls,staffFirst,numberTrials,phoneNumbers}.ts`

No secret values appear here; only environment variable **names** are used.

### Corrections to the audit

The audit is accurate on telephony. Two points are worth making more precise rather than treating the audit prose as a spec:

1. The audio media path and the webhook path are **different paths**. Carrier → OpenAI SIP is the audio path; the `live.transport.incoming` webhook to `/api/webhooks/openai/live` is a *signalling* call that lets the admin identify the business, record the call, reserve minutes and attach a worker. The audit's Appendix A compresses both into one arrow; diagrams D and F below separate them. Evidence: `docs/voice/runtime.md:87-97`, `apps/admin/app/api/webhooks/openai/live/route.ts:24-34`.
2. "Number inventory" is **per-country routing**, not a single global provider. `TELEPHONY_NUMBERS` maps countries to a carrier and a deployment can sell Twilio numbers in one country and Telnyx numbers in another. Evidence: `packages/providers/src/telephony/config.ts:25-47`, `docs/voice/runtime.md:375-385`.

---

## 1. The existing common telephony abstraction

### 1.1 Capability interfaces

`packages/providers/src/telephony/types.ts` defines the seam between business logic and carriers. A carrier is a `CarrierId` — the only two are `"twilio"` and `"telnyx"` (`types.ts:6-11`). A carrier's adapter is a `CarrierAdapters` object whose capabilities are **optional**:

| Capability | Interface | Responsibility |
|---|---|---|
| `inventory` | `NumberInventory` | search/list available numbers, monthly price, find owned number, purchase, release, classify "number unavailable" (`types.ts:52-69`) |
| `routing` | `NumberRouting` | point a number at the agent (`receptionist`), a fallback webhook (`fallback`), or the staff-first webhook (`staff_first`); declare `forwardsRefusedCalls` and `missingSetup()` (`types.ts:87-108`) |
| `sms` | `SmsSender` | send a text, build a status callback URL, price a message, classify permanent send errors (`types.ts:121-129`) |
| `verifier` | `PhoneVerifier` | send and check the onboarding code (`types.ts:134-139`) |
| `lineTypes` | `LineTypeLookup` | classify a number into the onboarding vocabulary (`types.ts:141-151`) |
| `callCost` | `CallCostLookup` | find the carrier's leg of a GPT-Live call and price it (`types.ts:153-171`) |

`CarrierAdapters` deliberately allows a carrier to omit capabilities when it has no credentials (`types.ts:173-182`). Two capability allowlists encode carrier limits in shared code: `CARRIERS_FORWARDING_REFUSED_CALLS = ["telnyx"]` (`types.ts:14-18`) and `CARRIERS_WITH_STAFF_FIRST = ["twilio"]` (`types.ts:20-24`). The number-routing modes are `receptionist | fallback | staff_first` (`types.ts:81-87`).

### 1.2 `createTelephony` and capability routing

`createTelephony(env, factories?)` in `packages/providers/src/telephony/registry.ts:65-104` is the composition root:

- It reads `telephonyRoutes(env)` (registry.ts:72) and builds **every** carrier whose factory returns adapters — credentials decide which carriers exist (registry.ts:73-77, 57-58).
- `forNumber(carrier)` resolves the adapter that owns a number, so texts, routing, release, pricing and fallback follow `phone_numbers.carrier`; rows predating the column are treated as Twilio (registry.ts:78-81, 39-43).
- Number search routes by country (`numbersCarrier`, registry.ts:82, 92-99).
- `verifier`, `lineTypes` and `alertSms` are chosen once by their own settings (registry.ts:83-85, 100-102).

`telephonyRoutes` in `config.ts` implements the `TELEPHONY_*` settings: `TELEPHONY_NUMBERS` (country:carrier pairs with `*` fallback), `TELEPHONY_VERIFY`, `TELEPHONY_LOOKUP`, `TELEPHONY_ALERT_SMS` (`config.ts:8-14, 49-57`). Malformed values (duplicate country, unknown carrier, bad syntax) throw at startup rather than silently buying from the wrong carrier (`config.ts:18-46`, `docs/voice/runtime.md:383`). All capabilities default to Twilio, so an unset deployment behaves as before (`config.ts:16, 49`).

### 1.3 Where business logic is decoupled — and where provider code remains

**Decoupled.** Domain and admin code call the interfaces, never a carrier SDK directly. Examples:

- Number offer/claim/provisioning accepts a `NumberInventoryProvider` (`packages/domain/src/server/phoneNumbers.ts:231-255`).
- `resolveNumberFallback` / `resolveRefusedCallForward` work on a business and a number; the caller does not need to know the carrier (`docs/voice/runtime.md:111-115`, `apps/admin/app/api/webhooks/twilio/voice/route.ts:47`, `apps/admin/app/api/webhooks/telnyx/voice/route.ts:27`).
- Billing reserve, minutes and cost live in the domain layer; the carrier-specific price lookup is injected through `CallCostLookup` (`types.ts:160-171`, `apps/worker/src/liveCalls.ts:5-19`).
- Capability limits are expressed in shared constants that domain code reads, e.g. staff-first carrier gating in `packages/domain/src/server/staffFirst.ts:7,26-33`.

**Provider-specific code that remains, by design:**

| Concern | Location |
|---|---|
| Twilio REST wrapper (SMS, Verify, Lookup, SIP trunk, CDRs) | `packages/providers/src/twilio/twilioProvider.ts` |
| Twilio adapter + Webhook signature | `packages/providers/src/twilio/twilioCarrier.ts`, `webhookSecurity.ts` |
| Twilio staff-first TwiML | `packages/providers/src/twilio/staffFirstTwiml.ts` |
| Telnyx REST client + adapter | `packages/providers/src/telnyx/telnyxClient.ts`, `telnyxCarrier.ts` |
| Telnyx webhook parsing + Ed25519 / URL-secret verification | `packages/providers/src/telnyx/webhooks.ts`, `webhookSecurity.ts` |
| Per-carrier inbound routes | `apps/admin/app/api/webhooks/{twilio,telnyx}/**` |
| A new carrier's required additions | adapter, id in `CARRIER_IDS`, and `/api/webhooks/<carrier>/` routes (`docs/voice/runtime.md:383`) |

The OpenAI SIP webhook is **carrier-neutral**: it reads dialled-number SIP headers in priority order and uses a carrier-specific fallback only for Telnyx (`apps/admin/app/api/webhooks/openai/live/route.ts:47-61`).

---

## 2. Provider comparison (verified)

| Aspect | Twilio | Telnyx |
|---|---|---|
| **Incoming calls (agent path)** | Number added to an Elastic SIP trunk whose origination URI is `sip:<project>@sip.api.openai.com;transport=tls`; a number off the trunk has no path to GPT-Live. Evidence: `twilioCarrier.ts:64-74`, `docs/voice/runtime.md:325-330,339`. | Per-number FQDN connection to `sip.api.openai.com:5061` (TLS, mandatory SRTP, Opus/PCMU/PCMA); the OpenAI project is set as the number's translated number. Evidence: `telnyxCarrier.ts:121-144,263-269`, `docs/voice/runtime.md:389-396`. |
| **Outgoing calls** | REST wrapper sends SMS/Verify and dials via TwiML; staff-first `<Sip>`/`<Dial>` legs dial GPT-Live. Evidence: `twilioProvider.ts`, `staffFirstTwiml.ts:92-97`. | Outbound transfers dial through `TELNYX_OUTBOUND_VOICE_PROFILE_ID`, attached to the FQDN connection with IP authentication (Telnyx refuses a profile on a connection that expects credentials). Evidence: `telnyxCarrier.ts:136-139`, `docs/voice/runtime.md:391-393`. |
| **Number inventory** | `NumberInventory` via `listAvailablePhoneNumbers` / `getPhoneNumberMonthlyPrice` / `findOwnedPhoneNumber`; regulatory documents per country. Evidence: `twilioCarrier.ts:51-63`, `docs/voice/runtime.md:343-371`. | Available numbers from `/available_phone_numbers`; masked numbers filtered out; monthly price read from the first offered number, USD only. Evidence: `telnyxCarrier.ts:157-185`. |
| **Number provisioning** | Synchronous purchase with `smsUrl` and `statusCallbackUrl` webhooks; UK/AU/NZ require an approved regulatory bundle. Evidence: `twilioCarrier.ts:56-62`, `docs/voice/runtime.md:343-371`. | Background `/number_orders`; polls, then throws `NumberOrderPendingError`, which preserves `orderId` for re-check every 10 minutes; fails after 5 days and releases the number. Evidence: `telnyxCarrier.ts:190-235`, `docs/voice/runtime.md:411`. |
| **Call forwarding (existing-number workflow)** | Caller forwards the old line to the dedicated CALLIVIO number (manual carrier setup, external). Detection from SIP `Diversion`/`History-Info`; `noteForwardedCall` records it. Evidence: `openai/live/route.ts:98-103`, `docs/voice/runtime.md:90,98-99`. | Same detection; translated number keeps the dialled number in `To`. Evidence: `telnyxCarrier.ts:263-267`, `openai/live/route.ts:47-48`, `docs/voice/runtime.md:406`. |
| **Out-of-minutes fallback** | Admin rejects the GPT-Live session with SIP **503**; trunk fails over to the disaster-recovery URL `/api/webhooks/twilio/voice`, which forwards via `resolveNumberFallback` (agent transfer number → verified owner mobile → busy), skipping the forwarded-from line. Evidence: `openai/live/route.ts:155-168`, `twilio/voice/route.ts:19-50`, `docs/voice/runtime.md:101-115`. | No disaster-recovery URL. Telnyx retries the 503 (duplicate `live.transport.incoming`) then forwards to a **per-number stored** `call_forwarding` target (`phone_numbers.refused_calls_forward_to`), set on each routing. Evidence: `telnyxCarrier.ts:247-277`, `docs/voice/runtime.md:113,410`. |
| **Media streaming** | Audio goes carrier → OpenAI SIP (TLS/SRTP); webhook only signals. Twilio sends G.711 by default; no silence/VAD settings on the trunk. Evidence: `docs/voice/runtime.md:77-83,87-97`. | Same SIP/SRTP media into OpenAI; per-number connection names the project in the Request-URI. Evidence: `docs/voice/runtime.md:389-396`. |
| **AI voice integration** | Identical GPT-Live `gpt-live-1` session; delegation to the shared agent core. Evidence: `packages/agent-core/src/live/session.ts:7`, `docs/voice/runtime.md:3-17`. | Identical; connection is built specifically to reach the same `sip.api.openai.com`. Evidence: `telnyxCarrier.ts:126-144`. |
| **Call transfers** | Handled by OpenAI SIP REFER from the call controller; Twilio staff-first `<Dial>` needs `referUrl` or REFER fails with 13802. No `transport.answered` on Twilio; hangup happens ~32 s after answer; 70 s `referred` timeout marks failure. Evidence: `callController.ts:1054-1094`, `staffFirstTwiml.ts:87-97`, `docs/voice/runtime.md:197-203`. | REFER works on a connection with an outbound voice profile; a Twilio→Telnyx→mobile transfer answered in testing. Telnyx→Telnyx calls are refused (project in `To`, possibly no connection header). Evidence: `docs/voice/runtime.md:408-409`, `telnyxCarrier.ts:136-139`. |
| **Staff-first transfer** | **Supported.** `desiredNumberRouting` can select `staff_first`; multi-step TwiML rings a staff phone, bridges only on pressing 1, then hands to GPT-Live or forwards. 600 bridged minutes/day cap; `billing_excluded` record. Evidence: `twilioCarrier.ts:75-82`, `staff-first/[step]/route.ts:88-170`, `packages/domain/src/server/staffFirst.ts:26-70`, `docs/voice/runtime.md:117-134`. | **Unsupported.** `routeNumber` throws on `staff_first`; the dashboard shows the setting as unavailable. Evidence: `telnyxCarrier.ts:252-254`, `types.ts:20-24`, `docs/voice/runtime.md:119`. |
| **Provider webhooks + signatures** | `x-twilio-signature` HMAC via `twilio.validateRequest`; trial numbers signed with auth token unless `x-twilio-signature-key-sid` is present. Routes: voice, status, sms, staff-first. Evidence: `twilio/webhookSecurity.ts:12-20`, `twilio/voice/route.ts:30-35`, `staff-first/[step]/route.ts:77-82`. | Ed25519 signature over `timestamp|rawBody`, 300 s tolerance; SMS/status always signed. TeXML voice URL may arrive unsigned, so it also accepts `TELNYX_TEXML_WEBHOOK_SECRET` as `?key=` (a documented weaker fallback). Evidence: `telnyx/webhookSecurity.ts:3-45`, `telnyx/voice/route.ts:23-28`, `docs/voice/runtime.md:414`. |
| **Number release** | `releasePhoneNumber` deletes the Twilio number; routing can move it off the trunk. Evidence: `twilioCarrier.ts:61,83-85`. | Deletes the number, then deletes only the per-number FQDN connection carrying the `Callivio-number` tag. Evidence: `telnyxCarrier.ts:40-41,146-155,236-243`. |
| **Pricing architecture** | `CallCostLookup.findLiveCallCost` finds the trunk call by caller + start time, plus child legs by SID/tree for staff-first; no trunk ⇒ no price. Cached on the call record. Evidence: `twilioCarrier.ts:95-109`, `types.ts:153-171`. | Prices from undeclared `sip-trunking` detail records: pages back (20×50) matching caller/connection/start, up to 1,000 records. API spec does not define the fields or the delay. Evidence: `telnyxCarrier.ts:42-44,299-327`, `docs/voice/runtime.md:412`. Fallback forwarding uses Programmable Voice rather than trunking rates; Twilio example ≈$0.023/min (2026-10-24). Evidence: `docs/voice/runtime.md:115`. |
| **Operational limitations** | 5-minute number offers, 30-minute call cap, 3-second sideband replay; REFER quirks above; no Serbian/Vietnamese/Tagalog/Ukrainian Polly voice for staff prompts. Evidence: `docs/voice/runtime.md:119,134,197-209`, `staffFirstTwiml.ts:8-22`. | unverified dialled-number path on Telnyx-to-Telnyx calls; call-cost record shape undocumented; requirement-group review can take days; fixed-language Verify; TeXML secret in URL. Evidence: `docs/voice/runtime.md:404-416`. |

---

## 3. Diagram D — Existing-number forwarding flow (exactly the requested path)

The "manual carrier setup" node is **external**: the business owner configures forwarding with their existing carrier. No CALLIVIO code performs it. The rest of the chain is implemented.

```mermaid
flowchart LR
  C[Customer dials existing business number] --> EBN[Existing Business Number]
  EBN --> CCF[Customer Carrier Forwarding]
  CCF --> DEST[Dedicated CALLIVIO Destination Number]
  DEST --> TP[Telephony Provider: Twilio or Telnyx Elastic SIP / FQDN]
  TP -->|SIP audio TLS/SRTP| OPENAI[OpenAI GPT-Live SIP endpoint]
  TP -.->|signalling: refused / out-of-minutes| FB[Out-of-minutes fallback]
  OPENAI -->|HTTP POST live.transport.incoming| WH[Webhook: /api/webhooks/openai/live]
  WH --> SIG{OPENAI_WEBHOOK_SECRET signature valid?}
  SIG -- no --> REJ400[400 Invalid signature]
  SIG -- yes --> HDR[Parse SIP headers in order:\ndiversion -> to -> p-called-party-id\n-> history-info -> x-callivio-called]
  HDR --> TNX{No dialled number found?}
  TNX -- yes --> CONN[X-Telnyx-Connection-id fallback:\nresolve_phone_by_carrier_connection('telnyx')]
  TNX -- no --> RESOLVE[app.resolve_business_by_phone\nfirst matching candidate wins]
  CONN --> RESOLVE
  RESOLVE --> REC[Record call + reserve minutes + load snapshot\n503 when out of minutes / 603 blocked / 486 trial ended]
  REC --> ACCEPT[Accept session: buildPhoneSessionConfig\nvoice + instructions from agent snapshot]
  ACCEPT --> ATTACH[attachWorkerToLiveSession\nPOST /internal/live/attach (token auth)]
  ATTACH --> AGENT[Assigned AI Agent: worker + agent-core tools]
  AGENT --> CONV[Customer Conversation: spoken reply via OpenAI]
  CONV --> C
  FB --> FWD{Twilio or Telnyx?}
  FWD -- Twilio --> DR[/api/webhooks/twilio/voice\nvalidateTwilioSignature -> resolveNumberFallback\ntransfer number -> owner mobile -> busy/]
  FWD -- Telnyx --> TEX[/api/webhooks/telnyx/voice\nEd25519 or ?key= secret\nper-number stored call_forwarding -> busy/]

  classDef external fill:#f4f4f5,stroke:#71717a,color:#3f3f46;
  classDef callivio fill:#eef2ff,stroke:#6366f1,color:#312e81;
  class EBN,CCF external;
  class TP,OPENAI,WH,SIG,HDR,TNX,CONN,RESOLVE,REC,ACCEPT,ATTACH,AGENT,FB,FWD,DR,TEX callivio;
```

Notes tied to evidence:

- Header order and the Telnyx connection fallback: `apps/admin/app/api/webhooks/openai/live/route.ts:47-61`.
- Business resolution with ordered candidates: `openai/live/route.ts:74-96`.
- Refusal codes and minute reservation: `openai/live/route.ts:141-218`, `docs/voice/runtime.md:91-92`.
- Direct worker attach because OpenAI replays only 3 seconds to a late sideband: `apps/admin/src/lib/live-prototype.ts:59-63`.
- Both fallbacks create **no call record and use no AI minutes** (`docs/voice/runtime.md:115`).

---

## 4. Diagram E — New number provisioning flow

```mermaid
flowchart TD
  DASH[Business Dashboard: search numbers] --> BE[Backend: telephony.numbers.listAvailablePhoneNumbers\nrouter picks carrier by country (TELEPHONY_NUMBERS)]
  BE --> INV[Provider Inventory: carrier NumberInventory\nlistAvailablePhoneNumbers + getPhoneNumberMonthlyPrice]
  INV --> OFFER[Sign 5-minute offer: issueOffer({businessId,userId,e164,\ncarrier,selection,exp}) with claimTokenSecret]
  OFFER --> CONF[Customer Confirmation: pick number, submit claim token]
  CONF --> CLAIM[reserveOnboardingNumberClaim:\nreadNumberOffer -> DB reserve_*_number_claim]
  CLAIM --> OUTBOX[enqueueOutbox: topic phoneNumber.provision\n(dedupeKey phone-claim:<id>:provision)]
  OUTBOX --> WORKER[Worker: outbox dispatcher claims job\nSKIP LOCKED, 10-attempt cap, DLQ]
  WORKER --> PROV{Number's carrier}
  PROV -- Twilio --> TPUR[Twilio: purchasePhoneNumber with\nsmsUrl + statusCallbackUrl; regulatory bundle;\naddNumberToSipTrunk → routeNumber]
  PROV -- Telnyx --> TTEL[Telnyx: create per-number FQDN connection\n→ /number_orders under requirement group\n→ /fqdn connection, translated_number, messaging profile\n→ TeXML fallback application]
  TPUR --> ASSIGN[phoneNumbers row: business + default agent\n+ carrier + carrier_connection_id; trial activation]
  TTEL --> ASSIGN
  ASSIGN --> WEBHOOKS[Per-carrier webhook setup by routeNumber:\nTwilio voice/staff-first fallback URLs;\nTelnyx call_forwarding refused-call target]
  WEBHOOKS --> INCOMING[Incoming Calls reach the assigned agent]
```

Evidence: signed offer and 5-minute lifetime (`packages/domain/src/server/phoneNumbers.ts:41-63,231-255`); claim reservation + outbox (`:266-294`); Twilio purchase/routing (`packages/providers/src/twilio/twilioCarrier.ts:51-87`); Telnyx connection/order/routing (`packages/providers/src/telnyx/telnyxCarrier.ts:190-277`); worker provisioning handler (`apps/worker/src/handlers.ts:1206-1253` per audit); outbox guarantees (`docs/CALLIVIO_REPOSITORY_AUDIT.md:103`).

---

## 5. Concurrency, usage measurement, recording/cost, WebRTC

### 5.1 Concurrency and call limits

- Each call reserves **5 minutes** (or what the plan has left), +5-minute top-ups 60 seconds before the goodbye, a **30-minute hard cap**; calls share the pool (Free plan's 30 minutes ⇒ six concurrent calls). Unlimited plans reserve nothing. Evidence: `docs/voice/runtime.md:91,193,168`, `packages/domain/src/server/liveCalls.ts:321`.
- **One worker per session**: Redis lock `live-attach:<sessionId>` taken on attach, renewed every 10 s, expires after 30 s; ownership is checked on renewal and a displaced worker detaches without hanging up (`apps/worker/src/liveCalls.ts:88-92,121-131,243-274`; `docs/voice/runtime.md:215-217`).
- Orphan recovery: `live.recoverOrphans` runs every minute, re-attaches or finishes calls whose worker died; SIGTERM drains instead of hanging up, and a draining worker returns 503 so the admin retries on the new deployment (`docs/voice/runtime.md:219-254`; `liveCalls.ts:139-145`).
- Admin attach is a **direct HTTP call**, not a queued job, within a 10-second budget with retries at 250/750 ms (`apps/admin/src/lib/live-prototype.ts:36-63`).

### 5.2 Usage measurement and billing

- Billed seconds come from OpenAI's `session.closed` usage; otherwise the larger of the last usage update and the worker's own measurement. WebRTC sessions have a 15-second minimum (OpenAI's setup charge). Evidence: `apps/worker/src/liveCalls.ts:94-107`.
- `finishLiveCall` writes the call record, billed seconds, estimated cost, and the voice-seconds usage events (`packages/domain/src/server/liveCalls.ts:229,257`). A top-up queues no separate Polar sync; the call finish replaces the reservation with actual seconds (`docs/voice/runtime.md:195`).
- The carrier's own price is looked up via `CallCostLookup` and cached; staff-answered and fallback-forwarded calls are excluded from AI minutes (`twilioCarrier.ts:95-109`, `docs/voice/runtime.md:132`).

### 5.3 Call recording and cost

- Sessions run with `store: true` (`packages/agent-core/src/live/session.ts:37,49`). Finishing a call queues a `call.saveRecording` outbox job that copies the stereo WAV from OpenAI into Callivio storage under the plan's retention (`docs/voice/runtime.md:256-262`).
- Retry ladder on OpenAI 404/409: 5/10/20/40/80/160 s over 6 attempts (`docs/voice/runtime.md:260`).
- OpenAI keeps its copy for 30 days and offers no deletion endpoint; Zero Data Retention makes `store` effectively false so no copy exists (`docs/voice/runtime.md:264-273`).

### 5.4 WebRTC browser calls

Browser calls (dashboard test calls, widget, prospect demos, landing demo) start at `/api/voice/live/session`, not through a carrier: the admin authorises the caller, checks minutes, loads the projected snapshot, creates the GPT-Live session with `buildBrowserSessionConfig`, records the call and asks the worker to attach (`docs/voice/runtime.md:136-157`; `packages/agent-core/src/live/session.ts:29-39`). The browser can only observe and close (`allowed_client_events: ["session.close"]`, `session.ts:19-35`); it cannot answer delegations. Browser calls end with `session.close` rather than SIP hangup (`callController.ts:1110-1118`).

---

## 6. Known untested gaps and limitations

These are **existing** limitations, not proposed removals:

| Gap | Evidence |
|---|---|
| **Telnyx header fallback untested against a real call**: `X-Telnyx-Connection-id` → `resolve_phone_by_carrier_connection('telnyx')` has never handled a live call; Telnyx-to-Telnyx calls may omit the header and get refused. | `docs/voice/runtime.md:404-410`, `openai/live/route.ts:49-61` |
| **Telnyx call-cost records undocumented**: sip-trunking detail-record fields and appearance delay are not in Telnyx's spec; the adapter assumes Twilio-like fields. | `telnyxCarrier.ts:299-327`, `docs/voice/runtime.md:412` |
| **Staff-first unsupported on Telnyx** (Twilio only); open questions remain in the spec. | `telnyxCarrier.ts:252-254`, `types.ts:20-24`, `docs/voice/runtime.md:119` |
| **Transfer quirks**: Twilio sends no `transport.answered`, hangs up OpenAI's leg ~32 s after answer; a 30 s timer recorded every Twilio transfer as `failed`; REFER needs `referUrl`. | `docs/voice/runtime.md:197-203`, `staffFirstTwiml.ts:87-97` |
| **TeXML webhook secret in URL** (`?key=`) because Telnyx does not say whether it signs that request — weaker than Ed25519 and may leak via logs/referrers. | `telnyx/voice/route.ts:23-28`, `telnyx/webhookSecurity.ts:40-45`, audit §14 |
| **Existing-number forwarding setup is manual and external**; detection depends on carrier headers. | `docs/voice/runtime.md:8-19,90` |
| **Greeting on phone calls not live-verified**; some calls never connect audio and cannot be fixed by greeting changes. | `docs/voice/runtime.md:53-83` |

---

## 7. Open decisions — **no final provider choice is declared**

Both carriers are implemented, credential-gated and routable in the same deployment (`registry.ts:71-104`; `docs/voice/runtime.md:373-385`). The audit explicitly requires preserving both adapters and both phone workflows (`docs/CALLIVIO_REPOSITORY_AUDIT.md:347`). This document records capability and readiness only; it does **not** recommend Twilio over Telnyx or vice versa. Any provider decision needs live-account validation first — the repository's own guidance is to run `pnpm voice:call` against a staging Telnyx number before routing production countries to Telnyx (`docs/voice/runtime.md:416`).

**PROPOSED (future work, not implemented):** a provider-neutral readiness dashboard that surfaces per-country registration status and the untested gaps above; an automated live test that exercises the Telnyx connection-id fallback and per-number cost lookup. Neither exists today.
