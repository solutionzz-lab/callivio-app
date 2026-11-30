# CALLIVIO AI — Technical Architecture

> Product: **CALLIVIO AI** — "Every Call. Every Opportunity."
> Operator: **100Solutionz Lab**
> Status of this milestone: **documentation only**. No source code, schema, migration, Git state, deployment configuration, dependency, or UI was changed.
> Companion documents: `docs/CALLIVIO_REPOSITORY_AUDIT.md` (baseline audit), `docs/CALLIVIO_IMPLEMENTATION_DECISIONS.md` (decision register), `docs/CALLIVIO_DASHBOARD_INFORMATION_ARCHITECTURE.md` (dashboard IA).

## How to read this document

Everything marked **EXISTING** is verified against source files in this repository, with `file:line` evidence. Everything marked **PROPOSED**, **FUTURE**, or **GATE** is a direction only — it does **not** exist today and requires approval before implementation. This document deliberately does not introduce new prices, new dependencies, a rewrite, or a microservices split (decisions CD-01, CD-15, CD-18 in `docs/CALLIVIO_IMPLEMENTATION_DECISIONS.md`).

The product model is **direct subscription only**: no reseller, partner/agency, white-label, software-licensing, or self-hosted offering is in scope. Code for those models exists in the tree and is catalogued under **GATE** in §12; it is preserved, not deleted (CD-10).

---

## 1. Mission and scope

CALLIVIO AI provides an AI receptionist for inbound phone calls and a website chat widget for the same businesses. It answers calls, books appointments, takes messages, and hands off to a human when the caller asks or the business rules require it. The initial market is salons and spas; clinics are deferred until healthcare safeguards are designed (CD-14).

The architecture must:

1. Keep the existing production-shaped monorepo working — no rebuild (CD-01, CD-02).
2. Keep tenant isolation strict and server-derived (CD-04, CD-06).
3. Keep durable side effects transactional and replay-safe (CD-08).
4. Reuse one approved knowledge base for phone and web channels while keeping channel histories separate (CD-09).
5. Present subscription and usage as separate financial categories without inventing final prices or allowances (CD-12, CD-13, BA-01–BA-05).
6. Gate out-of-scope commercial surfaces behind configuration rather than deleting them (CD-10, PD-08).

### Scope boundaries

| In scope (EXISTING, preserved) | Out of product scope (GATE, preserved in code) | Not present (PROPOSED/FUTURE) |
|---|---|---|
| Admin dashboard, marketing site on marketing hosts, widget iframe/loader | Partner console, partner site, platform keys | Salon/spa-specific domain model and intake |
| Role-specific PostgreSQL + RLS, transactional outbox, BullMQ worker | Affiliate program, white-label pages/plans | Dedicated Call History / Recordings / Transcripts screens |
| GPT-Live voice, text agent, knowledge, booking, SMS, inbox | Self-hosted licensing, self-hosted support catalog | Operator MFA, mandatory email verification |
| Polar hosted billing, calendars, Firecrawl, SMTP, PostHog, Turnstile | Partner Stripe Connect / partner packages | Healthcare safeguards (clinics deferred) |
| MCP server, v1 public API, CLI, Zapier | Partner MCP tools, partner v1 routes | Final CALLIVIO price catalog |

---

## 2. Guiding principles

| Principle | How it is realized today (EXISTING) |
|---|---|
| **One deployable, modular monolith plus a worker** | Next.js App Router app in `apps/admin`; long-running worker in `apps/worker`. No service-per-feature split (CD-15). |
| **Tenant context is transaction-local and server-derived** | `withBusinessTransaction` issues `set_config(..., true)` inside the transaction (`packages/db/src/client.ts:92-110`, `packages/db/src/rls/context.ts:13-15`). |
| **Least privilege is asserted in production** | `assertDatabaseRole` rejects superuser / `rolbypassrls` / role-creation rights (`packages/db/src/client.ts:140-154`); admin startup asserts all four runtime roles (`apps/admin/src/lib/startup-role-assertion.ts:6-11,28-53`). |
| **Side effects are durable** | Domain writes and outbox rows are inserted in the same transaction; dedupe key, `SKIP LOCKED`, 10-attempt cap, dead-letter (`packages/db/src/outbox.ts:27-47,66-137`). |
| **External inputs are untrusted** | Proxy sets trusted brand headers, strips client-supplied ones, enforces CSRF origin, HSTS and cache policy (`apps/admin/proxy.ts:192-321`); webhooks are signature-verified. |
| **Shared business logic, channel-specific sessions** | `packages/agent-core` tools and `packages/domain` snapshots feed both phone and web chat; sessions differ (`packages/agent-core/src/live/session.ts:29-51`). |
| **Graceful operations** | Worker drains live calls on SIGTERM before closing pools (`apps/worker/src/index.ts:325-338`). |
| **Redesign by tokens, not rewrites** | Theme tokens and shared primitives are the intended control points for any future light redesign (PD-10). |

---

## 3. Verified existing architecture

### 3.1 Runtime surfaces (EXISTING)

- **Next.js App Router host** (`apps/admin`) serves three surfaces from one deployment: the operator dashboard (route group `(dashboard)`), the public marketing site on hosts listed in `MARKETING_HOSTS` (route group `(marketing)`, see `docs/deployment/marketing-site.md`), and the widget iframe (route group `(app)` at `/embed/[key]`).
- **No root `app/layout.tsx` exists.** Each route group renders its own document root: `src/app/root-document.tsx:18-45` for all groups except the widget, and `src/app/widget-document.tsx:12-30` for the widget, which forces light theme and omits product analytics/saved language.
- Providers are layered in `src/app/base-providers.tsx:92-120` (query client, i18n, branding, theme, toasts) and `src/app/providers.tsx:14-24` (adds `LocaleProvider` and `ProductAnalytics` for non-widget pages).
- **Widget delivery:** Vite-built IIFE loader (`packages/embed`), served at `/embed.js` and copied to `apps/admin/public/embed/`; the iframe is the `(app)/embed/[key]` route. The loader is brand/locale aware via proxy headers (`apps/admin/proxy.ts:282-297`).

### 3.2 Proxy and branding (EXISTING)

`apps/admin/proxy.ts` is the single request-entry policy layer:

- Resolves the brand from the request host and sets trusted brand headers, discarding any client copy (`:192-221`, `:294`).
- Marketing hosts are dispatched to the marketing proxy first (`:197-200`).
- Applies security headers (`security-headers.ts`), HSTS in production, per-route cache control, and locale negotiation (`:125-169`, `:247-297`).
- Rejects CSRF-origin-mismatched state changes on `/api/` (`:312-320`).
- Honours maintenance mode, with health probes and the TLS ask exempt (`:112-123`, `:224-228`).
- Rewrites partner hosts to partner-owned prerendered pages — a surface that is **GATE** for the direct-SaaS product (`:299-307`).

Client-provided brand headers can never reach a page: every branch forwards the proxy's own over them (`:193-195`). Visible brand color is applied at `root-document.tsx:34` via `brandColorStyle`.

### 3.3 Data layer: role-specific clients + RLS (EXISTING)

- `createDatabaseClient(role)` builds an isolated `pg.Pool` per role with `application_name = Callivio:<role>` (`packages/db/src/client.ts:14-27,78-90`).
- Roles: `Callivio_migrator`, `Callivio_auth`, `Callivio_app`, `Callivio_worker`, `Callivio_dispatcher`, `Callivio_readonly`, `Callivio_finance_export` (`:14-21`).
- `roleDatabaseUrl` prefers an explicit `<ROLE>_DATABASE_URL`, then derives from `DATABASE_URL` plus the role password (`:54-65`). **Risk:** when no role password is present it silently returns the base URL — on a fresh install that is the superuser (`:58-60`). Production startup assertions protect admin and worker, but not short-lived scripts (PD-06).
- Tenant context is four `set_config` calls in one round trip, transaction-local (`packages/db/src/rls/context.ts:13-15`). `RlsContext` carries `userId`, `businessId`, `actorType`, and `platformKeyId` (the last is a partner-era field — GATE).
- `withBusinessTransaction` opens a transaction, applies context, runs the callback, and records latency/error telemetry (`packages/db/src/client.ts:92-131`).
- Schema: single Drizzle module `packages/db/src/schema/index.ts`, ~2,614 lines; migrations are hand-written SQL in `packages/db/migrations/` registered in `packages/db/src/migrations/raw-migrations.ts`, with a file/registry parity test. New tables enable and force RLS.

### 3.4 Durable side effects: transactional outbox + BullMQ worker (EXISTING)

- `enqueueOutbox(tx, …)` inserts the outbox row in the **caller's transaction**, with a `dedupeKey` and `onConflictDoNothing` (`packages/db/src/outbox.ts:27-62`).
- `claimOutboxBatch` uses `FOR UPDATE SKIP LOCKED` under the dispatcher role, increments attempts, and fences claims with a fresh lock token (`:66-105`).
- Failures re-schedule with `lastError` (redacted, truncated) and dead-letter after `OUTBOX_MAX_ATTEMPTS = 10` (`:10-14,118-137`).
- `apps/worker` runs ~85 job handlers across BullMQ queues, schedulers, and the outbox dispatcher; on SIGTERM it sets `draining`, calls `liveCalls.drain(...)`, closes queues/connections and telemetry (`apps/worker/src/index.ts:325-338`). New attaches during drain receive 503 so the admin can retry elsewhere (`apps/worker/src/liveCalls.test.ts:515-524`).

### 3.5 Voice: GPT-Live + agent-core (EXISTING)

- **Session config:** fixed `LIVE_MODEL = "gpt-live-1"`; browser and phone configs share instructions from the business snapshot and `store: true` so recordings can be copied (`packages/agent-core/src/live/session.ts:7,29-51`). Browser sessions expose a narrow allow-list of events to the client; only the sideband can inject instructions or answer delegations (`:17-35`).
- **Text model:** `AI_CHAT_*`; default `gpt-6-luna`, `high` reasoning, Responses API on OpenAI, chat-completions on OpenAI-compatible endpoints (`packages/agent-core/src/model.ts:7-10,28-34,166-187`). Delegation uses `AI_DELEGATION_*` at `low` reasoning with `priority` tier; summaries use `AI_SUMMARY_*` at `low` (`:87-128`).
- **Agent:** `ToolLoopAgent` with a 4-step cap, capability-driven tools, and snapshot-based instructions (`packages/agent-core/src/agent.ts:37-47`).
- **Attach path:** the admin attaches the worker directly to `/internal/live/attach` because the sideband replay window is only 3 s; the worker serializes delegations and emits a 4 s "still working" message. The call controller handles transfers, wrap-up, and endings (`packages/agent-core/src/live/callController.ts:1054-1094`).
- **Recording:** OpenAI retains the WAV 30 days; `call.saveRecording` copies it to Callivio storage with a retry ladder. ZDR disables copying. This is verified in source config (`store: true`) and operational docs (`docs/voice/runtime.md`).

### 3.6 Provider adapters (EXISTING)

`packages/providers` wraps third parties behind capability interfaces:

| Capability | Adapter / evidence |
|---|---|
| Telephony | `src/telephony` capability routing by `TELEPHONY_*` settings; Twilio (Elastic SIP trunk + disaster recovery URL) and Telnyx (per-number FQDN connection) (`packages/providers/src/telephony/index.ts`, audit §10) |
| Calendars | Google Calendar, Cal.com, Calendly adapters; worker wiring at `apps/worker/src/index.ts:64-73` |
| Web ingestion | Firecrawl with SSRF guard, redirect:error and origin-confined pagination (`docs`, audit §13) |
| Email | Plain SMTP via nodemailer (Resend delivery webhook not configured — audit §13) |
| Billing | Polar hosted checkout/meters/usage events; Stripe Connect exists only for partner packages (GATE) (`packages/domain/src/server/billing.ts:690-943`) |
| Analytics/errors | PostHog (browser consent-aware + worker error capture), Cloudflare Turnstile |

No new provider dependency is proposed in this milestone.

### 3.7 Integration surfaces (EXISTING)

- **MCP:** `apps/admin/src/lib/mcp/handler.ts` exposes stateless Streamable HTTP at `/api/mcp`; authentication is bearer API key or OAuth grant; each tool call is audited (`handler.ts:34-54,157-203`). **18 business tools are verified** — `name:` entries at `apps/admin/src/lib/mcp/tools.ts:161-400`. Each tool maps to one v1 domain operation and requires the same scope (`tools.ts:59-62`). A partner tool set also exists (GATE).
- **v1 public API:** ~60 route handlers under `apps/admin/app/api/v1/`, with a `[...path]` fallback 404 and a generated `openapi.json` route. Pipeline: bearer key → scope → business → rate limit → idempotency, with cross-business header rejection.
- **CLI and Zapier:** `packages/cli` is HTTP-only against v1 (types from `publicApi/operations.ts`); `integrations/zapier` is a separate npm/Jest project. Both are preserved.

---

## 4. Diagram A — overall system architecture

```mermaid
flowchart TB
  subgraph Clients[Client surfaces]
    Browser["Operator browser"]
    Widget["Website visitor + IIFE loader /embed.js"]
    Caller["Phone caller via carrier"]
    Machine["API client: CLI / Zapier / MCP"]
  end

  subgraph Edge["Edge: apps/admin"]
    Proxy["Next.js proxy + branding<br/>apps/admin/proxy.ts"]
    Admin["App Router: dashboard + marketing<br/>route handlers + Server Actions"]
    WidgetApp["Widget iframe /embed/[key]"]
    Integr["/api/mcp + /api/v1 + webhooks"]
  end

  subgraph Core["Durable core"]
    DB[("PostgreSQL 16 + pgvector<br/>role clients + forced RLS")]
    Redis[("Redis 7<br/>queues, locks, rate limits")]
    Outbox["Transactional outbox<br/>dedupe + DLQ"]
    Worker["BullMQ worker<br/>handlers + schedulers"]
  end

  subgraph Voice["Voice and agent"]
    GPTLive["OpenAI GPT-Live gpt-live-1"]
    AgentCore["agent-core: ToolLoopAgent + tools"]
    Domain["domain: snapshot, booking, liveCalls, sms"]
    Storage[("S3 / local storage<br/>recordings + uploads")]
  end

  subgraph ThirdParty["External providers"]
    Carrier["Twilio SIP / Telnyx FQDN"]
    Polar["Polar billing"]
    Cal["Google / Cal.com / Calendly"]
    Obs["OTLP collector + PostHog"]
    Other["Firecrawl + SMTP + Turnstile"]
  end

  Browser --> Proxy
  Widget --> Proxy
  Caller --> Carrier
  Machine --> Integr
  Proxy --> Admin
  Proxy --> WidgetApp
  Proxy --> Integr
  Admin --> DB
  Admin --> Redis
  Admin -->|"internal /live/attach"| Worker
  WidgetApp --> DB
  Integr --> DB
  Domain --> Outbox
  Admin --> Outbox
  Outbox --> DB
  Worker --> Outbox
  Worker --> DB
  Worker --> Redis
  Worker --> Storage
  Carrier -->|"SIP"| GPTLive
  GPTLive -->|"live.transport.incoming webhook"| Integr
  Worker -->|"sideband WebSocket"| GPTLive
  AgentCore --> Domain
  Worker --> AgentCore
  GPTLive -->|"delegations"| Worker
  Worker --> Polar
  Worker --> Cal
  Worker --> Other
  Admin --> Obs
  Worker --> Obs
```

**Notes.** (1) The worker attaches to GPT-Live directly; the admin does not proxy media. (2) All tenant reads/writes go through `withBusinessTransaction`; the outbox row shares that transaction. (3) PARTNER/white-label/self-hosted branches of the proxy and admin are **GATE** and would be drawn as disabled in a post-gating architecture. (4) **PROPOSED/FUTURE:** a salon/spa domain module and any separate usage ledger would sit inside `Core` beside `domain`; neither exists today.

---

## 5. Diagram B — frontend-to-backend request flow

```mermaid
sequenceDiagram
  participant U as Browser / widget / API client
  participant P as Next.js proxy
  participant A as Admin route handler / Server Action
  participant O as operatorRoute (authz)
  participant T as withBusinessTransaction
  participant D as Postgres (forced RLS)
  participant Q as Outbox + Redis
  participant W as Worker

  U->>P: HTTP request (host, cookies or bearer key)
  P->>P: resolve brand by host; strip client brand headers
  P->>P: locale, cache policy, HSTS, CSRF origin check
  P->>A: forward with trusted brand + locale headers
  A->>O: authenticate operator / API key
  O->>O: brand + path + UUID + businessId cross-check
  O->>T: open transaction with RlsContext
  T->>D: set_config app.user_id / business_id / actor_type (true)
  T->>D: tenant-scoped query or mutation
  D-->>T: rows visible only to this business
  T-->>A: result
  opt durable side effect
    A->>D: insert outbox row in same transaction
    D-->>Q: row available for dispatch
    Q->>W: claim (SKIP LOCKED) by topic
    W->>D: job runs inside withBusinessTransaction
  end
  A-->>P: response + security/cache headers
  P-->>U: response
```

**Failure paths (EXISTING):** unresolvable host → 404 or maintenance 503 (`proxy.ts:216-220`); CSRF mismatch → 403 (`:312-320`); role assertion failure at startup → process refuses to run (`startup-role-assertion.ts:48-51`); outbox failure → retry then dead-letter with redacted error (`outbox.ts:118-137`).

---

## 6. Diagram C — business onboarding flow

### 6.1 Correction to the audit

The baseline audit calls onboarding a **"6-step flow"**. Source shows this is imprecise:

- The authoritative **direct** stage sequence has **7 stages**: `create_business`, `website`, `language`, `phone_number`, `attribution`, `meet`, `choose_plan` (`packages/shared/src/onboardingStages.ts:28`). `phone_number_claiming` is a transitional sub-state and `complete` is terminal (`:1,13-18`).
- The **visible progress indicator** shows **6 dots**: sign-up plus five direct dots (`business`, `website`, `number`, `attribution`, `meet`); `language` and `reading` share the website dot, and `plan` shares the meet dot (`:99-106`). This is almost certainly what the audit counted.
- Partner paths differ: partner full = 4 stages, activity = 1 (`:29-30`).

Both facts are reflected below. Existing routes are listed in `docs/CALLIVIO_REPOSITORY_AUDIT.md §6` and verified in `apps/admin/app/(onboarding)/onboarding/`.

### 6.2 Existing direct-onboarding flow (EXISTING)

```mermaid
flowchart TD
  S["Sign-up (public route)"] --> B["create_business<br/>/onboarding/business"]
  B --> W["website<br/>/onboarding/website"]
  W --> L["language<br/>/onboarding/language<br/>(shares website dot)"]
  L --> R["/onboarding/reading<br/>(wait screen, no stage)"]
  R --> N["phone_number<br/>/onboarding/number"]
  N --> PC["phone_number_claiming<br/>(transitional)"]
  PC --> AT["attribution<br/>/onboarding/attribution"]
  AT --> M["meet<br/>/onboarding/meet"]
  M --> PL["choose_plan<br/>/onboarding/plan<br/>(shares meet dot)"]
  PL --> C["complete → /<br/>(dashboard home)"]
  BR["/onboarding/brand<br/>(shares business dot)"] -.-> B
  BC["/onboarding/billing/success"] -.-> PL
```

Stage-to-route mapping is authoritative in `onboardingStages.ts:8-19`; stage ordering and dot grouping at `:28,99-106`. The API exposes a parallel, order-independent progress view (`GET /onboarding`, `POST /onboarding/complete`) with skippable items — see `packages/shared/src/publicApi/schemas.ts:518-533`.

### 6.3 What changes for direct-SaaS-only (PROPOSED / FUTURE — nothing implemented)

| Change | Status | Rationale / constraint |
|---|---|---|
| Remove partner/activity branches from stage resolution | **PROPOSED** | CD-10; `onboardingSteps` currently branches on `partnerId`/`accessLevel` (`onboardingStages.ts:39-42`). |
| Remove `verify_phone` step from the direct path | **PROPOSED** | It already is not in `directSteps`; it is partner-only (`:28-30,71-74`). |
| Fold a salon/spa service-and-staff setup into `business` / `meet` | **PROPOSED** | PD-09; no industry-specific model exists today. |
| Keep plan selection last, after a free trial starts | **EXISTING** | Direct steps put `choose_plan` after `meet`; number claim starts the trial (`onboardingStages.ts:24-28`). |
| Separate subscription from usage in billing UI | **PROPOSED** | CD-12; requires approved catalog (BA-01–BA-05). |
| Preserve LobbyStack-derived `brand`/`reading` transitional routes | **EXISTING (compatibility)** | `dotRoute` still maps them (`:106`); do not delete before migration is complete. |

---

## 7. Diagram J — human escalation / transfer flow

Two distinct mechanisms exist; both are EXISTING.

### 7.1 Staff-first Twilio (EXISTING)

```mermaid
flowchart TD
  C["Caller dials staff-first number"] --> T["Twilio POST /api/webhooks/twilio/staff-first/incoming"]
  T --> V["validateTwilioSignature"]
  V -->|invalid| R["reject"]
  V -->|valid| H["hours decision: shouldRingStaffFirst()"]
  H -->|open / always| S["ringStaffTwiml → ring staff phone"]
  S --> A{"staff answer outcome"}
  A -->|answered| SA["recordStaffAnsweredCall; no AI minutes"]
  A -->|refused / no answer| F["forwardTwiml → AI agent leg"]
  H -->|closed| F
  F --> O["OpenAI SIP → live.transport.incoming webhook"]
```

Evidence: `apps/admin/app/api/webhooks/twilio/staff-first/[step]/route.ts:64-163`; `packages/shared/src/transferPolicy.ts:13-17` (`shouldRingStaffFirst`); `packages/providers/src/twilio/staffFirstTwiml` signatures in the route import (`:6`). Telnyx explicitly does **not** support staff-first (`telnyxCarrier.ts:254`, audit §10).

### 7.2 Transfer tool + failed-transfer alerting (EXISTING)

```mermaid
sequenceDiagram
  participant C as Caller
  participant G as GPT-Live session
  participant W as Worker callController
  participant D as domain / Postgres
  participant N as Operator notifications
  participant H as Human at business

  C->>G: asks for a person / urgent issue
  G->>W: transferCall delegation
  W->>W: isTransferPermitted(snapshot, evidence)
  Note over W: mode always / on_request / on_urgent / during_business_hours;<br/>requires transfer_number (transferPolicy.ts:19-32)
  W->>D: reserve transfer attempt
  W-->>G: { ok: true, transferring: true }
  G-->>C: spoken announcement
  W->>W: transferAfterAnnouncement → SIP REFER
  W->>W: onTransfer("referring" → "referred")
  alt answered / transport.answered
    W->>W: transferAnswered → onTransfer("completed")
    W->>H: caller connected
  else REFER error or no outcome in timeout
    W->>W: transferFailed → console.error + instructions.append
    W->>D: setTransferState("failed")
    D->>N: queueOperatorAlertInTransaction("transferFailed")
    N->>H: "Live call transfer failed" alert
    W-->>G: offer to take a message; call stays with agent
  end
  W->>D: finalize call, billed seconds, outbox jobs
```

Evidence: `packages/agent-core/src/tools.ts:635-671` (`transferCall` tool); `packages/agent-core/src/live/callController.ts:1054-1094` (REFER, timeout, `transferFailed`); `packages/shared/src/transferPolicy.ts:19-32`; `packages/domain/src/server/voice.ts:390` (alert on `transferState === "failed"`); `packages/domain/src/server/notifications.ts:578,603,737` (`transferFailed` event key and fallback alerts); `packages/agent-core/src/live/callController.test.ts:1140-1468` (failure tests).

**PROPOSED/FUTURE:** a unified escalation policy screen, Telnyx staff-first parity, and a transfer-attempt ledger — none exists. Human escalation remains a **business decision** (BA-07: staff-first ring, message-only, or both).

---

## 8. Component boundaries

| Boundary | Owns | Does not own | Evidence |
|---|---|---|---|
| `apps/admin` | HTTP surface, auth, proxy/branding, dashboard/marketing/widget rendering, v1/MCP route handlers | Long-running jobs, media sessions | `apps/admin/proxy.ts`, `src/app/**`, `app/api/**` |
| `apps/worker` | BullMQ handlers, outbox dispatch, schedulers, GPT-Live sideband controller, recordings | UI, request auth | `apps/worker/src/index.ts`, `handlers.ts`, `liveCalls.ts` |
| `packages/domain` | Booking, live-call state, SMS, snapshots, notifications, billing reconciliation | HTTP transport, queue mechanics | `packages/domain/src/server/**` |
| `packages/db` | Drizzle schema, migrations, role clients, RLS context, outbox primitives | Business rules | `packages/db/src/**` |
| `packages/agent-core` | Tools, instructions, session config, model selection, call controller | Persistence | `packages/agent-core/src/**` |
| `packages/providers` | Carrier/calendar/email/embedding adapters and webhook signature checks | Tenant authorization | `packages/providers/src/**` |
| `packages/shared` | Contracts, billing catalog, onboarding stages, transfer policy, locales | Runtime I/O | `packages/shared/src/**` |
| `packages/telemetry` | OTLP logs/traces/metrics, redaction, PostHog | Business events' semantics | `packages/telemetry/src/**` |
| `packages/embed`, `packages/cli`, `integrations/zapier` | Widget loader, HTTP CLI, Zapier app | Core domain | respective `package.json` |

Rule for changes: durable business logic goes in `packages/domain`, persistence in `packages/db`, provider specifics in `packages/providers`, and operator UI in `apps/admin` using shared design-system primitives.

---

## 9. Deployment topology

### 9.1 Existing

- **Docker Compose** (local/CI): PostgreSQL 16 + pgvector, Redis 7 with AOF/`noeviction`, optional MinIO profile, TLS/e2e overlays (`docker-compose.yml:1-38`, audit §3). Note the stale `POSTGRES_DB: lobbystack` default (`:6`) — identity cleanup is PD-01.
- **Dokploy** is **current production and staging** (moved from Railway on 2026-10-21): one VPS, five services per environment — Postgres, Redis, `migrator`, `worker`, `admin`; R2 storage; Cloudflare proxy in front (`docs/deployment/dokploy.md:3,20-34`).
- **Railway** IaC (`.railway/railway.ts`) is a **frozen rollback**, admin in maintenance mode and worker/staging stopped (`docs/deployment/railway.md:3-7`). The audit's "Railway IaC/template" is correct as an artifact but should not be read as the active production target.
- **Worker drain requirements (EXISTING):** production worker stop grace 31 minutes with `LIVE_DRAIN_TIMEOUT_MS=1825000`; staging 2 minutes / `85000` (`dokploy.md:40`). `liveCalls.drain()` lets calls finish, new attaches get 503, and SIGTERM closes queues/pools/telemetry (`apps/worker/src/index.ts:325-338`; `apps/worker/src/liveCalls.ts:134-144`). Any future deploy change must preserve this ordering.

### 9.2 PROPOSED / FUTURE (not implemented)

- A **direct-SaaS deployment profile** that sets the gating flags off for partner/affiliate/white-label/self-hosted surfaces at build and runtime (PD-08).
- A **parity CI guard** so stale `@lobbystack/*` filters and `Callivio_*` env mismatches fail the build (PD-01).
- No serverless migration: the long-running worker, SIP sideband, schedulers, and drain-on-deploy require a container/long-running platform (TA-01).

---

## 10. Observability (EXISTING)

- `@Callivio/telemetry` exports OTLP logs, traces and metrics; default trace sampling is **10%** via `ParentBasedSampler` + `TraceIdRatioBasedSampler` (`packages/telemetry/src/node.ts:31-39,184-190`).
- Aggressive redaction is applied to spans and exception text before export (`RedactingSpanProcessor`, `redactOtelExceptionText`; `node.ts:186,125`; `src/redaction.ts`).
- PostHog receives exception/error tracking and browser analytics; consent-aware in the browser. There is no Sentry.
- Database instrumentation records pool wait, query duration and transaction duration histograms (`packages/db/src/client.ts:29-40,112-128`).
- Health endpoints: admin `/api/health/live` and `/api/health/ready`; worker `/health/live` on port 3002 with a `draining` flag that fails readiness (`apps/worker/src/health.ts:10,25`). Readiness is deliberately not gated on a short Redis/Postgres blip for the worker (`dokploy.md:42`).
- **Known baseline issue:** one telemetry redaction test expects mixed-case `app.Callivio.com` while `new URL(...).toString()` lowercases the host; fix is PD-14 (audit §15). This is a test expectation, not a behaviour change.

**PROPOSED/FUTURE:** per-section dashboard performance budgets and a product-level escalation funnel metric — not present.

---

## 11. Error handling and backward compatibility

| Concern | Existing behaviour | Constraint for changes |
|---|---|---|
| Duplicate side effects | Outbox `dedupeKey` + `onConflictDoNothing`; idempotency keys on v1 mutations (`outbox.ts:27-47`, `publicApi/constants.ts`) | Never remove dedupe keys or make a job non-idempotent. |
| Failed jobs | Retry with backoff, 10-attempt cap, dead-letter with redacted `lastError` (`outbox.ts:118-137`) | Preserve DLQ and alerting. |
| Webhook replay | `providerEvents.onConflictDoNothing` + signature verification | Keep verification and one-time storage on every inbound route. |
| Legacy identifiers | `legacy_convex_id` on 11+ tables still read by Polar lookup, finance export, call/contact display; `receptionist_profiles` compatibility view; deprecated agent instruction columns | Do not drop in this milestone. |
| Legacy onboarding stages | `plan`, `knowledge`, `greeting`, `test_call`, `goal` mapped forward (`onboardingStages.ts:44-55`) | Keep until no old admin can run. |
| Transitional CSS | `globals.css:3-40` remaps slate/teal classes with `!important` during redesign | Keep or deliberately rework in the design milestone, not here. |
| License notices | `LICENSE:1-3`, `THIRD_PARTY_NOTICES.md:3-33` preserved verbatim | CD-17: never reword for brand. |
| Build/deploy identity | Stale `@lobbystack/*` filters and Windows-only admin build script (audit §14/§16) | PD-01/PD-02 must land before relying on CI/build results. |

No backward-incompatible schema, route, or config change is proposed in this milestone.

---

## 12. PRESERVE / GATE / PROPOSED

### 12.1 Components to PRESERVE (EXISTING, in scope)

- Next.js App Router admin, marketing site, widget iframe + `/embed.js` loader; proxy/branding pipeline.
- Role-specific DB clients, forced RLS, composite FKs, startup role assertions.
- Transactional outbox, dedupe, DLQ, BullMQ worker + schedulers, SIGTERM drain.
- GPT-Live sessions, agent-core tools/instructions/model selection, call controller, recording pipeline.
- Booking, inbox, contacts, conversations, analytics, agents, knowledge/pgvector, notifications, onboarding.
- Phone workflows A (forwarding) and B (new-number purchase) for Twilio and Telnyx; staff-first Twilio; transfer + failed-transfer alerting.
- Polar hosted billing; calendars; Firecrawl; SMTP; PostHog; Turnstile.
- MCP (18 business tools), v1 public API, CLI, Zapier.
- Telemetry redaction, health endpoints, retention/restore tooling, LICENSE and third-party notices verbatim.

### 12.2 Components to GATE (existing code, out of product scope — preserve but disable by default)

| Surface | Evidence it exists | Gating intent |
|---|---|---|
| Partner console + partner site | `apps/admin/app/(partner)/partner/[partnerId]/*` (10 pages); proxy partner rewrite (`proxy.ts:299-307`) | PD-08; keep code/data, default off |
| Partner-owned Stripe Connect packages and partner overage | `app/api/v1/partner/**`, `packages/domain/src/server/partner.ts`, `billing.ts` partner branches | PD-08 |
| Platform keys / partner scopes | `packages/shared/src/publicApi/constants.ts:86-93`, `publicApi/operations.ts` | PD-08 |
| Affiliate program | `app/(dashboard)/affiliate`, `app/(marketing)/…/affiliate-program`, `api/affiliate*` | PD-08 |
| White-label | `app/(marketing)/…/white-label`, white-label plan/pages, partner-site route group | PD-08 |
| Self-hosted licensing + support catalog | `app/(marketing)/…/pricing/self-hosted`, `self_host` plan, self-host docs | PD-08; no self-hosted offering |
| Partner MCP tools / partner v1 routes | `handler.test.ts:636`, `app/api/v1/partner/**` | PD-08 |

Gating must be configuration-driven, default off for CALLIVIO AI, and verified by route tests so a URL cannot reach a gated surface (OR-04). Nothing is deleted in this milestone (CD-10, BA-12).

### 12.3 PROPOSED / FUTURE work (none implemented)

1. **Salon/spa domain layer** — industry services, staff, intake, booking rules on the generic catalog (PD-09, requires business approval).
2. **Dedicated granular screens** — Call History, Recordings, Transcripts, Transfers, Leads, Invoices, Usage Reports, System Health, reusing existing APIs/components (PD-11; see dashboard IA doc).
3. **Direct-SaaS onboarding profile** — single stage sequence, plan-last trial logic preserved, partner branches removed from resolution.
4. **Security hardening** — mandatory email verification, Redis-backed rate limits, Telnyx webhook tightening, no silent superuser fallback, operator MFA (PD-03–PD-07).
5. **Billing finalization** — approved catalog, separate subscription vs usage presentation, possible minimal metering ledger (CD-12, CD-13, PD-15, BA-01–BA-05).
6. **CI/identity baseline** — parity guard, cross-platform build, green test/lint/build/e2e on target OS (PD-01, PD-02, PD-13, PD-14).
7. **Premium LIGHT design** — token/primitive-level redesign, no feature-logic changes (PD-10; see dashboard IA doc).
8. **Healthcare safeguards** — only when clinics are un-deferred (CD-14).

---

## 13. Confidence and verification notes

| Claim | Confidence | Evidence |
|---|---|---|
| Proxy resolves brand by host, strips client headers, enforces CSRF/HSTS/cache | High | `apps/admin/proxy.ts:192-321` |
| No root `app/layout.tsx`; two document roots | High | `root-document.tsx:18-45`, `widget-document.tsx:12-30`; glob found no `app/layout.tsx` |
| Theme is `defaultTheme="system"`; widget forced light | High | `base-providers.tsx:96`, `widget-document.tsx:25` |
| Role-specific DB clients + production role assertion | High | `packages/db/src/client.ts:14-21,78-90,140-154`; `startup-role-assertion.ts:6-11,28-53` |
| Transaction-local RLS context (`set_config … true`) | High | `packages/db/src/rls/context.ts:13-15`, `client.ts:92-110` |
| Outbox in-transaction insert, dedupe, SKIP LOCKED, 10 attempts, DLQ | High | `packages/db/src/outbox.ts:27-47,66-137` |
| Worker drain on SIGTERM; 503 for new attaches | High | `apps/worker/src/index.ts:325-338`; `liveCalls.test.ts:515-524`; `dokploy.md:40` |
| GPT-Live model `gpt-live-1`, `store:true`, narrow browser events | High | `packages/agent-core/src/live/session.ts:7,17-38,41-50` |
| Text model defaults and delegation/summary config | High | `packages/agent-core/src/model.ts:7-10,87-128,166-187` |
| Transfer tool, REFER, failed-transfer operator alert | High | `tools.ts:635-671`; `callController.ts:1054-1094`; `voice.ts:390`; `notifications.ts:578,603,737` |
| Staff-first Twilio webhook; Telnyx unsupported | High | `api/webhooks/twilio/staff-first/[step]/route.ts:64-163`; audit §10 `telnyxCarrier.ts:254` |
| 18 business MCP tools | High (counted `name:` entries) | `apps/admin/src/lib/mcp/tools.ts:161-400` |
| v1 API ~60 routes, fallback and OpenAPI | High | `apps/admin/app/api/v1/**` glob; `v1/[...path]/route.ts`, `v1/openapi.json/route.ts` |
| Telemetry 10% default sampling, OTLP + PostHog, redaction | High | `packages/telemetry/src/node.ts:31-39,184-190,270-395`; `src/redaction.ts` |
| Dokploy is current production; Railway frozen rollback | High | `docs/deployment/dokploy.md:3`, `railway.md:3-7` |
| Premium light design is future work | High | `docs/CALLIVIO_IMPLEMENTATION_DECISIONS.md` PD-10, CD-18 |

### Corrections to the baseline audit

1. **Onboarding is not a "6-step flow."** The authoritative direct path has **7 stages** (`onboardingStages.ts:28`); the UI progress dots number **6** because sign-up counts as a dot and `language`/`reading` and `plan` share dots with `website` and `meet` (`:99-106`). This document uses the source values.
2. **Railway is not the active production target.** Production/staging moved to Dokploy on 2026-10-21; Railway is frozen as a rollback (`docs/deployment/dokploy.md:3`, `railway.md:3-7`). This document treats Dokploy as current and Railway as rollback/future-self-host documentation.
3. **MCP tool count** is stated here as **18 business tools verified**; the audit's "~40 partner tools" are acknowledged only as a partner tool set (GATE) and were not counted for this document.
4. **Self-hosting is documented in the tree** (`railway.md:3`, marketing `pricing/self-hosted`), but the product target excludes a self-hosted offering. This document lists it under GATE rather than as a supported capability.

No claim in this document was reused from the audit without a source check. Where the source was not opened for a detail (for example exact partner-tool counts or live cloud prices), the document says so or omits the number.
