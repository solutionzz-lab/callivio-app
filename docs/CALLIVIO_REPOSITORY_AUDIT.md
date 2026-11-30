# CALLIVIO AI — Repository Audit & Baseline Assessment (PROMPT 01/60)

> Product: **CALLIVIO AI** — "Every Call. Every Opportunity."
> Company: **100Solutionz Lab**
> Audit date: 2026-11-23
> Scope: read-only inspection of the existing repository. No application code, schema, migrations, production data, Git remote, or deployment configuration was changed. This document is the only file created.

## Classification rubric used in this report

| Grade | Meaning |
|---|---|
| **A** | Implemented, wired, and covered by colocated tests in the tree (tests present; execution status stated separately in §15) |
| **B** | Implemented but unverified (no colocated test found, or config-gated/optional) |
| **C** | Partially implemented |
| **D** | Placeholder / simulation / fallback stub |
| **E** | Missing |

> Presence of a test file is **not** the same as a passing test run. §15 records the commands actually executed and their real outcomes.

---

## 1. Executive summary

This repository is a **LobbyStack-derived Callivio fork**: a mature, production-shaped TypeScript monorepo with a Next.js 16 admin/dashboard + marketing site, a long-running BullMQ/Outbox worker, PostgreSQL 16 + pgvector with role-based RLS, Redis, GPT-Live voice, Twilio + Telnyx telephony, Polar/Stripe billing, MCP/public API, widget, partner console and a large certification suite.

The functional core is **largely Grade A**: booking, calls, inbox, contacts, analytics, agents, knowledge, widget, onboarding, voice delegation, billing, webhooks, background jobs, MCP and the v1 API all have real implementations and colocated tests.

The dominant risk is **not missing features — it is an incomplete rebrand and build/deploy wiring**:

- Dockerfiles, CI and e2e scripts still filter `@lobbystack/*` packages that no longer exist (all manifests are `@Callivio/*`). These builds/filters match no workspace.
- CI still reads `LOBBYSTACK_*` reliability/auth env vars while code reads `Callivio_*`.
- `LICENSE` still carries `Copyright (c) 2026 LobbyStack contributors` (legally preserved, but stale for product identity).
- `.env.example`, Docker/compose names and marketing strings retain LobbyStack defaults.
- The root `pnpm build` admin script uses POSIX inline env syntax that fails on Windows `cmd.exe`, so the build cannot be validated from this host as-is.

From a CALLIVIO AI product standpoint, the most important **business-model mismatch** is that the codebase contains a full **partner/white-label, affiliate, platform-key, reseller, self-hosted licensing and marketing stack** — all explicitly out of scope for the intended direct-SaaS-only product. This should be **preserved but disabled/hidden by configuration**, not deleted, in later prompts.

The existing UI is a **dark-capable, system-themed shadcn/Base UI design system**. A future premium light redesign can be introduced safely through theme tokens and shared primitives (§4, §20) without touching feature logic.

---

## 2. Repository and Git overview

- **Branch:** `master`. **Working tree:** clean at audit start (`## master...origin/master`).
- **Remotes:** single `origin` → `https://github.com/solutionzz-lab/callivio-app.git` (private). **No upstream remote configured.**
- **History:** one commit, `cffccf6 Initial import: Callivio monorepo with deployment fixes`. The repository is a **copied snapshot / fresh repository**, not a GitHub fork with an upstream link.
- **Origin:** Callivio-branded fork/copy of LobbyStack. Evidence: `scripts/replace_lobbystack_to_callivio.ps1:1-9` (case-insensitive replacement over ts/tsx/json/md only), `LICENSE:3`, dozens of `replacement:*` certification scripts in `package.json:62-107`, and surviving LobbyStack strings in Docker/CI/env/marketing (§17).
- **Governance docs:** `README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `GLOSSARY.md`, `SECURITY.md`, `THIRD_PARTY_NOTICES.md`, `CODE_OF_CONDUCT.md`.
- **LICENSE:** MIT, `Copyright (c) 2026 LobbyStack contributors` (`LICENSE:1-3`) — original notice preserved. `THIRD_PARTY_NOTICES.md:3-33` reproduces `apps/admin` adaptation notice and `Copyright (c) 2024 Sat Naing`.
- **.gitignore:** ignores `.env*` except `.env.example` (`:11-13`), `.lobbystack/`, `.platform-keys/`, `.partner-invites/`, `.replacement-backups/`, `.scratch/`.
- **Env templates:** `.env.example` (275 lines) covers all providers; note the rebrand mix — `Callivio_*_PASSWORD` (`:94-105`) alongside `LOBBYSTACK_*` flags, `lobbystack.localhost`, DB name `lobbystack`, and `EMAIL_FROM=100solution ...`.

**Secrets handling in this audit:** `.env` and `.env.local` were not read. No API key, password, token or secret value appears in this document — only variable names.

---

## 3. Technology stack (verified against config, not README)

| Layer | Actual implementation / version | Evidence |
|---|---|---|
| Package manager | pnpm 12.15.0, `minimumReleaseAge: 4320` (3-day cooldown), large security override set, `patchedDependencies` for `front-matter@4.0.2` | `package.json:6`, `pnpm-workspace.yaml:1-110` |
| Node | `>=26.0.0`; Docker base `node:26.13.0-bookworm-slim` (digest-pinned) | `package.json:8`, `Dockerfile.admin:2,12` |
| Workspace | `apps/*`, `mintlify`, `packages/*`; Zapier excluded (own npm) | `pnpm-workspace.yaml:1-4` |
| Frontend | Next.js **16.4.6** (security-patched during this engagement), React **19.3.1**, Tailwind 4.3.3, shadcn 4.23.0 / Base UI + CVA, Lucide/Iconify | `apps/admin/package.json:58,63-65,88,104` |
| Language | TypeScript dual majors: `typescript6@^6.0.2` aliased as `typescript`, plus `@typescript/native` = TS 7; strict + `exactOptionalPropertyTypes`, ESM/Bundler, `@Callivio/*` paths | `package.json:115,125`, `tsconfig.base.json:2-30` |
| Backend | Next.js route handlers + Server Actions; long-running worker (tsup/Node) | `apps/admin`, `apps/worker` |
| Database | PostgreSQL 16 + pgvector (`pgvector/pgvector:pg16`), Drizzle ORM `^0.45.4`, drizzle-kit `^0.31.11`, `pg ^8.23.1` | `docker-compose.yml:3`, `packages/db/package.json:31-32`, `pnpm-lock.yaml:355` |
| Migrations | 213 hand-written SQL + 2 Drizzle-generated baseline; journal `__Callivio_migrations`; SHA-256 recorded; test enforces file/registry parity | `packages/db/src/migrations/raw-migrations.ts:7-243`, `packages/db/src/cli.ts:754-866` |
| Cache/queues | Redis 7 (Compose 7.4-alpine, Railway 7-alpine), `ioredis ^6.0.0`, `bullmq ^6.3.11`; transactional outbox in Postgres | `apps/admin/package.json:54`, `apps/worker/package.json:22-24`, `packages/jobs/package.json:22-23` |
| Auth | Better Auth **1.7.14** (core, oauth-provider, passkey, cimd), Turnstile, OTP plugin, OAuth 2.1 | `apps/admin/package.json:32-45`, `apps/admin/src/lib/auth.ts` |
| AI | Vercel AI SDK `ai ^7.0.159`, `@ai-sdk/react ^4.0.163`, `@ai-sdk/openai 4.0.106`, OpenAI-compatible provider; GPT-Live `gpt-live-1` | `packages/agent-core/src/model.ts:7-34`, `packages/agent-core/src/live/session.ts:7` |
| Telephony | Twilio `^6.1.2`, Telnyx adapter; SIP + WebRTC | `packages/providers/src/{twilio,telnyx,telephony}` |
| Testing | Vitest `^5.0.5` (14 configs), Playwright `^1.64.1`, Jest 29 (Zapier), `node --test` build-config | `package.json:45,120,126`, `apps/admin/package.json:86` |
| Observability | Custom `@Callivio/telemetry`: OTLP logs/traces/metrics, 10% default trace sampling, PostHog errors/analytics, aggressive redaction; no Sentry | `packages/telemetry/src/node.ts:147-222,272-395`, `src/redaction.ts:1-48` |
| Deployment | Docker Compose (+TLS/e2e overlays), 3 Dockerfiles, Railway IaC/template, Dokploy production runbook | `docker-compose*.yml`, `.railway/*`, `docs/deployment/*` |

**Version inconsistencies:** `@next/eslint-plugin-next` 16.4.3 vs Next 16.4.6; `drizzle-orm` override `^0.45.3` vs declared `^0.45.4` (lockfile resolves 0.45.4); TS 6/7 dual install vs README "TypeScript 6.x" badge; Mintlify resolves a second React 19.2.3.

---

## 4. Application architecture

```mermaid
flowchart LR
  Browser[Browser / Widget] --> Proxy[Next.js proxy + branding]
  Proxy --> Admin[apps/admin: dashboard, marketing, API routes]
  Admin --> DB[(PostgreSQL 16 + pgvector\nRLS roles)]
  Admin --> Redis[(Redis 7)]
  Admin -->|internal /live/attach| Worker[apps/worker]
  Worker --> DB
  Worker --> Redis
  Worker --> Storage[(S3 / local storage)]
  Worker --> OpenAI[OpenAI GPT-Live + AI chat]
  Carrier[Twilio / Telnyx SIP] --> OpenAI
  OpenAI -->|live.transport.incoming webhook| Admin
  Worker --> Providers[Polar, Stripe, Calendars, Firecrawl, SMTP, PostHog]
```

Key architectural facts:

- **No root `app/layout.tsx`.** Each route group renders its own document root: `src/app/root-document.tsx:18-45` (all groups) and `src/app/widget-document.tsx:12-30` (widget-only, forced light, no analytics). Providers: `src/app/base-providers.tsx:35-117`, `src/app/providers.tsx:14-24`.
- **Proxy/branding layer:** `apps/admin/proxy.ts:167`, `security-headers.ts:109` — resolves brand by host, sets trusted brand headers, enforces origins/HSTS/CSRF.
- **Durable side effects:** domain writes and outbox rows are inserted in the **same transaction** (`packages/db/src/outbox.ts:27-47`), with `dedupeKey`, `SKIP LOCKED` claiming, 10-attempt cap and DLQ (`:10-14,66-137`).
- **Multi-tenant DB access:** every tenant operation goes through `withBusinessTransaction` → `set_config(app.user_id, app.business_id, app.actor_type, app.platform_key_id, true)` (`packages/db/src/client.ts:92-110`, `src/rls/context.ts:3-16`).
- **Role assertion in production:** admin/worker assert their configured DB role and reject superuser/`rolbypassrls`/`rolcreaterole`/`rolcreatedb` (`client.ts:140-154`, `apps/admin/src/lib/startup-role-assertion.ts:28-53`).

---

## 5. Existing feature inventory

| Module | Key files/routes | DB tables | Grade | Notes / risks |
|---|---|---|---|---|
| Admin dashboard home | `(dashboard)/page.tsx`, `live-overview-surface.tsx` | calls, messages, usage | A | Collocated tests exist |
| Inbox (calls + messages) | `(dashboard)/inbox/**`, `inbox/` components | conversations, messages, calls, inboxItems | A | Unified surface; no separate `/calls` or `/messages` routes (intentional) |
| Appointments | `(dashboard)/appointments/**`, `booking.ts` | appointments, appointmentChangeVerifications | A | GiST no-overlap exclusion |
| Contacts / conversations | `(dashboard)/contacts/**`, `sms.ts`, `widgetLiveChat.ts` | contacts, conversations, messages, contactPasscodes | A | web_chat keys on `widgetVisitorId` |
| Analytics | `(dashboard)/analytics/**`, `analytics/route.ts` | calls, messages, unitEconomics* | A | — |
| AI agents | `(dashboard)/agents/**`, `agent/**`, `packages/agent-core` | agents, agentRules, agentKnowledgeExclusions | A | Renamed from `receptionist_profiles` in 0183 |
| Knowledge base | `(dashboard)/business/knowledge/**`, `knowledge/**` API | knowledgeDocuments/Chunks/Snippets, websiteIngestionJobs | A | pgvector embeddings, GIN tsvector |
| Website chatbot/widget | `packages/embed`, `(app)/embed/[key]`, `api/widget/**` | widgetKeys, widgetVisitors | A | IIFE loader + iframe; `/embed.js` route with fallback stub (D only when asset missing) |
| Phone numbers | `phone-numbers/**`, `onboarding/phone-numbers/**` | phoneNumbers, onboardingNumberClaimEvents | A | Twilio + Telnyx; WebWorkflow B below |
| Calls / recordings / transcripts | `api/calls/**`, `liveCalls.ts`, `callController.ts` | calls, transcripts, conversationSessions | A | Recording copied from OpenAI into storage |
| Billing & usage | `api/billing/**`, `polar/*`, `billing.ts` | billingAccounts/Transactions/UsageEvents/UsageMonths | A | Hosted Polar + partner Stripe Connect |
| Notifications | `notifications.ts`, `api/notifications/**` | notifications, operatorNotification* | A/B | `live-notification-settings-surface` has no test → B |
| Onboarding | `(onboarding)/**`, `api/onboarding/**` | deploymentBranding, businesses, claims | A | 6-step flow; every surface has tests |
| Authentication | `(public)/[locale]/{login,signup,...}`, `auth-card.tsx` | users, accounts, sessions, verifications, passkeys | A | Google/passkey/OTP; email verification opt-in |
| Platform admin / partner console | `(partner)/**`, `partner/**` API | partners, partnerMembers, partner* tables | A | **Out of CALLIVIO AI scope — preserve but gate** |
| Affiliate / white-label / self-hosted licensing | `affiliate/**`, `white-label` marketing, `self_host` plan | affiliate* tables, selfHostedSupportCatalog | A | **Out of scope — preserve but gate** |
| Background worker | `apps/worker/src/{index,handlers,scheduler,outboxDispatcher}` | outboxMessages, providerEvents | A | ~85 job types, 5 queues, DLQ, schedulers |
| Provider webhooks | `api/webhooks/**` | providerEvents | A | Signature verification on all inbound routes |
| MCP / public API / CLI / Zapier | `src/lib/mcp/**`, `api/v1/**`, `packages/cli`, `integrations/zapier` | apiKeys, webhookEndpoints, idempotencyKeys | A | 18 business MCP tools + ~40 partner tools |

**No primary dashboard area is a pure simulation.** The clearest partially-migrated signals are transitional `slate-*`/`teal-*` CSS overrides in `apps/admin/app/globals.css:3-40`.

---

## 6. Frontend route map ( condensed )

| Group | Document root | Major routes |
|---|---|---|
| `(dashboard)` | `root-document.tsx` | `/`, `/inbox`, `/appointments`, `/contacts[/[contactId]]`, `/analytics`, `/agents[/[agentId]/*]`, `/business/*`, `/workspace/*`, `/account/*`, `/setup-guide`, `/demos`, `/affiliate` |
| `(app)` | `widget-document.tsx` | `/embed/[key]` (widget iframe) |
| `(marketing)` | `root-document.tsx` | `/site/[locale]` + pricing, features, solutions, about, blog, docs/api, affiliate-program, white-label, privacy, terms, search, changelog |
| `(partner)` | `root-document.tsx` | `/partner[/login|signup|accept-invite]`, `/partner/[partnerId]/*` |
| `(partner-site)` | `root-document.tsx` | white-label copies of public auth pages |
| `(sensitive)` | `root-document.tsx` | verify-email, reset-password/[token], oauth/consent, demo/[token], check-in/[token], unsubscribe/[token] |
| `(public)` | `root-document.tsx` | login, signup, forgot-password, reset-password, accept-invite, claim-demo, confirm-email-change |
| `(onboarding)` | `root-document.tsx` | attribution, business, brand, number, verify-phone[/code], language, meet, website, reading, plan, billing/success |

**Redesign control points for Prompts 07–12 (do not change in Prompt 01):**

1. `apps/admin/app/theme.css:9-88` (light tokens) and `:90-165` (dark): `--background`, `--card`, `--table-header`, `--primary` (deep indigo), `--secondary` (teal), `--border`, `--chart-1..5`, `--sidebar*`; alias map `:167-255`; radius `:240-246`; shadows `:248-251`; page-intro gradients `:572-592`.
2. `src/app/base-providers.tsx:96` — `defaultTheme="system"`, `enableSystem`; light-only design would use `forcedTheme="light"` (widget already does this at `widget-document.tsx:25`). Mode toggles in `nav-user.tsx:60,77` and `partner-shell.tsx:224,251`.
3. Sidebar: `src/components/ui/sidebar.tsx:168,241,413-427`; usage in `navigation/navigation-sidebar.tsx:120`; width `sidebar.tsx:26`, `dashboard-shell.tsx:75`; partner sidebar `partner-shell.tsx:29-41`; mobile `mobile-tab-bar.tsx:35`.
4. Cards/tables: `src/components/ui/surface.tsx:5` (`surfaceClassName`), `card.tsx:5-19`, `table.tsx:31-38,46-52`, `loading-skeletons.tsx:9`.
5. Typography: `theme.css:1-6,168,254,275-280,325-418` (Geist, `type-*` utilities).
6. `globals.css:3-40` — legacy slate/teal `!important` remaps; must be kept or reworked.
7. Brand color override by host/partner: `root-document.tsx:34` (`brandColorStyle`).

Skeletons use shadcn `Skeleton` (`ui/skeleton.tsx:3-11`) and `HiddenTextSkeleton`/`aria-busy` patterns; empty states use `ui/empty-state.tsx:11-23`. A redesign must preserve these accessibility behaviours.

---

## 7. Backend API map ( condensed )

| Group | Grade | Evidence (all under `apps/admin/app/api/`) |
|---|---|---|
| Auth | A | `auth/[...all]`, `auth/providers`, `auth/email-otp/*`; lib `auth.ts` |
| Billing | A | `billing/**`, `package-billing/**`, `partner/billing/**`, `webhooks/polar`, `webhooks/stripe` |
| Calls / recordings | A | `calls/**`, `calls/[callId]/recording/{route,audio}` |
| Appointments / calendars | A | `appointments/**`, `calendar/{google,calcom,calendly}/**`, `time-off/**` |
| Contacts / messages / inbox | A | `contacts/**`, `messages`, `inbox`, `notifications/**` |
| Knowledge / uploads | A | `knowledge/**`, `uploads/**`, `storage/local` |
| Agents / rules | A | `agent/**`, `agents/**`, `rules` |
| Widget | A | `widget/{config,session,chat,history,stream,lead}`, `widget-keys` |
| Voice / live | A | `voice/live/session`, `voice/live/session/end`, `realtime`, `tls/ask` |
| Onboarding / setup | A / B | `onboarding/**`, `setup/**` (setup/forwarding B) |
| Partner / platform keys | A | `partner/**`, `partner/platform-keys/**`, `api-keys/**` |
| MCP / OAuth | A | `mcp`, `oauth/consent`, `oauth-grants/**`, `lib/mcp/**` |
| v1 public API | A | `v1/**` (~60 routes), `v1/[…path]` fallback 404, `v1/openapi.json` |
| Outbound webhook management | B | `webhook-endpoints/**`, `webhook-deliveries/**` (domain transport tested) |
| Health / feedback / demo | A / B | `health/{live,ready}`, `feedback` (B), `demo/{preview,claim}` |

**Domain layer** (`packages/domain/src/server/`): `booking.ts` (checkAvailability :274, findOpenings :298, book :350, cancel :501, reschedule :702), `liveCalls.ts` (start :68, turns :129, finish :213, orphan list :298), `sms.ts` (receive :204, claim :281, status :448), `notifications.ts` (:662-834), `snapshot.ts`/`snapshotCache.ts`, `partner.ts`, `billing.ts`. All tenant work uses `withBusinessTransaction`.

---

## 8. Database schema overview

- Single Drizzle schema module: `packages/db/src/schema/index.ts` (2,614 lines), exported at `:2591`; `allTenantTables` `:2527-2589`; `vector(1536)` custom type `:32-43`; `bytea` `:45-49`.
- **Auth:** users, accounts, sessions, verifications, passkeys, OAuth 2.1 client/token/grant tables (`:2369-2525`).
- **Core tenant:** businesses, businessMemberships, staff, services, businessHours, closures, phoneNumbers, agents, contacts, conversations, conversationSessions, messages, calls, transcripts, appointments, knowledge*, widgetKeys/Visitors.
- **Ops/billing:** billingAccounts, billingTransactions, billingUsageEvents/Months, providerEvents, outboxMessages, idempotencyKeys, auditLogs, webhookEndpoints/Events/Deliveries/Attempts, unitEconomics*, apiKeys.
- **Partner (out of scope):** partners, partnerMembers, partnerDomains, partnerPlatformKeys, partner*, platformKeyBusinesses, businessTemplates.
- **Migrations:** 213 raw SQL files + 2 generated baseline; registry enforces parity (`raw-migrations.test.ts:21-38`); concurrent-index directive `^-- (?:Callivio|lobbystack):concurrent-index …` (`raw-migrations.ts:226-230`) runs files outside a transaction and validates index validity (`src/cli.ts:807-866`).
- **Legacy:** `legacy_convex_id` on 11+ tables (still read by Polar lookup, finance export, call/contact ID display); `receptionist_profiles` compatibility view; deprecated agent instruction columns.

---

## 9. Multi-tenant security assessment

```mermaid
flowchart TD
  Req[Request] --> OperatorRoute[operatorRoute: brand, path, UUID, businessId cross-check\napps/admin/src/lib/operator-request.ts:82-114]
  OperatorRoute --> Tx[withBusinessTransaction\nset_config app.* (transaction-local)]
  Tx --> RLS[RLS policies: business_id = app.current_business_id()\n+ membership / actor_type checks]
  RLS --> Definer[SECURITY DEFINER resolvers\nREVOKE PUBLIC + narrow GRANT]
  Definer --> Result[Tenant-scoped result]
```

- **Verified controls:** forced RLS on tenant tables; `app.current_actor_type()` binds actor to `current_user` so an app-role session cannot claim worker/dispatcher (`0002_rls.sql:25-39`); production role assertion rejects privileged roles; `operatorRoute` checks UUID-consistent `businessId` across query/header/body and re-checks role inside the transaction; public API pipeline is bearer key → scope → business → rate limit → idempotency with cross-business header rejection (`public-api/http.ts:161-201`).
- **Composite FKs** from phoneNumbers/calls/conversations/agentRules/widgetKeys to `(agents.businessId, agents.id)` prevent naming another business's agent even if RLS were bypassed (`schema/index.ts:693,795,886,957,1060,1353`; `cli.ts:274-308`).
- **Cross-tenant probes** exist: `VERIFY_RLS_BEHAVIOR=true` runs live tests (`cli.ts:868-990`) — foreign services invisible, business switch yields 0 rows, role-spoof denied.
- **Residual risk (HIGH if misconfigured):** `roleDatabaseUrl()` falls back silently to the base `DATABASE_URL` when a role password/env URL is missing (`client.ts:58-60`). On a fresh install that is the **superuser**, bypassing RLS. Production admin/worker startup assertions catch this for those two processes, but short-lived scripts/tools and legacy `LOBBYSTACK_*` env names in CI/Compose can bypass them.
- **Unverified:** carrier webhook tenant lookups call `db.execute(sql…)` outside `withBusinessTransaction` (`carrier-webhooks.ts:20-21,74-77`; `openai/live/route.ts:54,80-81`) — read-only, correctness depends on resolver internals. No cross-tenant write path observed.
- **Unverified:** auth outbox messages are tenantless (`auth.ts:246-250`); worker-side send scoping not inspected.

---

## 10. Phone system architecture

### Workflow A — existing number forwarding → AI receptionist (Grade A, partially live-verified)

Caller dials the business's existing number → the owner configures carrier forwarding to the CALLIVIO number (setup is manual, documented in `mintlify/getting-started/forward-calls.mdx:8,19,29-58`; detection is from SIP headers, `forwarded-calls.ts:10-16`). The carrier trunk sends to OpenAI SIP; OpenAI POSTs `live.transport.incoming` to `api/webhooks/openai/live/route.ts`; signature via `OPENAI_WEBHOOK_SECRET`; business identified from ordered headers `diversion → to → p-called-party-id → history-info → x-callivio-called` (`route.ts:47-48`) using `app.resolve_business_by_phone`; Telnyx fallback `X-Telnyx-Connection-id` (`:49-61`). Then answer/snapshot/reserve minutes/attach worker (`:141-218`). Out-of-minutes: Twilio SIP 503 → disaster recovery URL `/api/webhooks/twilio/voice` → transfer number or owner mobile, else busy; Telnyx retries 503 then uses stored per-number `call_forwarding` (`docs/voice/runtime.md:101-115`). Forwarding uses no AI minutes and creates no call record.

### Workflow B — new CALLIVIO number (Grade A, carrier-dependent steps need credentials)

Search → HMAC-signed 5-minute offer (`phoneNumbers.ts:42-63,240-244`) → claim reservation + outbox `phoneNumber.provision` (`:266-294`) → worker purchase/routing/assignment (`handlers.ts:1206-1253`) → `phoneNumbers` row with business + default agent, carrier webhooks, trial activation (`phoneNumbers.ts:451-487`). Twilio: `voiceUrl`, `smsUrl`, `statusCallback`, Elastic SIP trunk. Telnyx: per-number FQDN connection, messaging profile, translated number, failure forwarding; orders can stay pending up to 5 days.

### Twilio vs Telnyx

| Aspect | Twilio | Telnyx |
|---|---|---|
| Agent path | Elastic SIP trunk + disaster recovery URL | Per-number FQDN to `sip.api.openai.com:5061` |
| Dialled-number header | Diversion / To; `<Sip>` needs `X-Callivio-Called` | To via `ignore_for_to_header`; connection-id fallback **untested** |
| Refused calls | 503 → DR URL | 503 retry → stored `call_forwarding` |
| Staff-first | Fully implemented (TwiML steps) | Explicitly unsupported (`telnyxCarrier.ts:254`) |
| Signature | `x-twilio-signature` HMAC | Ed25519 + timestamp; TeXML may use `?key=` secret (MEDIUM risk) |
| Verify | Verify service (locale-aware) | Verify profile (fixed language) |
| Ordering | Synchronous | Background order, review can take days |
| Cost lookup | CDR + child legs by SID/time | Undocumented sip-trunking CDRs, paged |
| Other | REFER needs `referUrl`; no `transport.answered`, 70s failure timeout | `referUrl` unobserved; Telnyx→Telnyx calls refused |

Concurrency: 5-minute reservation per call from a shared plan pool, +5-min top-ups, 30-min cap; one worker per session via Redis lock `live-attach:<id>` renewed every 10 s; orphan recovery each minute; SIGTERM drain (`docs/voice/runtime.md:168,193-195,213-254`).

---

## 11. AI and voice infrastructure

- **Text model:** `AI_CHAT_*`; default `gpt-6-luna`, `high` reasoning, Responses API on OpenAI; OpenAI-compatible endpoints use chat completions (`packages/agent-core/src/model.ts:7-34,166-186`). `AI_DELEGATION_*` defaults to same model on `low` + `priority` tier; `AI_SUMMARY_*` on `low` (`:87-128`).
- **Voice model:** fixed `gpt-live-1` (`live/session.ts:7`); voice from snapshot, default `marin`.
- **Agent:** `ToolLoopAgent` (`agent.ts:40-47`), 4-step cap, capability-driven tools from `capabilities.ts:171-299`; instructions from `instructions.ts:102-130,228-294` (16,384-token GPT-Live context cap).
- **Flow:** browser WebRTC via `api/voice/live/session`; phone via OpenAI SIP webhook. Admin attaches worker directly to `/internal/live/attach` because the sideband replay window is 3 s (`live-prototype.ts:59-63`). Worker controller serializes delegations, sends 4 s "still working", uses SIP REFER for phone transfers, SIP hangup for phone / `session.close` for browser (`callController.ts:1239-1369,1054-1118`; `docs/voice/runtime.md:159-218`).
- **Recordings:** `store:true`; `call.saveRecording` outbox job copies OpenAI WAV into Callivio storage with retry ladder 5/10/20/40/80/160 s; OpenAI retains 30 days; ZDR disables copying (`docs/voice/runtime.md:256-273`).
- **Voice eval:** `pnpm voice:eval` (`scripts/voice/live-call-eval.ts`), `pnpm voice:call` (`scripts/voice/test-call.ts`). Grade A; needs `OPENAI_API_KEY` and live credentials.

---

## 12. Billing architecture

- **Catalog** (`packages/shared/src/billing.ts`): Free (1,800 s voice, 10 SMS, 5 chats), Starter $30/mo / $288/yr (9,000 s, 50 SMS, 20 outbound, 50 chats, 1 number, 20¢/min overage), Pro $100/mo / $960/yr (30,000 s, 200 SMS, 100 outbound, 200 chats, 1 number, 18¢/min), Enterprise managed; partner tiers $49/$199/$499 per month (`:323-542`).
- **Providers:** Polar for hosted plans, checkout, meters, usage events (`billing.voice_minutes`, `alert_sms_segments`, `outbound_call_attempts`, extra numbers, partner pool overage); Stripe Connect for partner-owned packages and partner business overage reporting (`stripeConnect.ts:5-10`; `handlers.ts:819-845`).
- **Flow:** admin writes checkout request + outbox → worker creates Polar checkout → browser redirects → Polar webhook stored once (`providerEvents.onConflictDoNothing`) → `billing.reconcile` updates records (`docs/providers/polar.md:223-235`).
- **Environment variables:** `POLAR_ACCESS_TOKEN`, `POLAR_WEBHOOK_SECRET`, `POLAR_ORGANIZATION_ID`, `POLAR_API_BASE_URL`, 4 plan product IDs, `POLAR_EXTRA_NUMBERS_PRODUCT_ID`, 6 partner tier product IDs; token needs `events:write` + `subscriptions:write` (`docs/providers/polar.md:156,178-215`).
- **Self-hosted:** no hosted billing enforcement; extra numbers free (`self_host` plan `hostedBilling:false`, unlimited allowances). **This must be removed from the CALLIVIO AI product surface in later prompts.**
- **Grade A.** Operational gap: confirm live Polar prices before accepting payments (`docs/providers/polar.md:17`).

---

## 13. Third-party integrations

| Integration | Status / evidence |
|---|---|
| Google Calendar, Cal.com, Calendly | A — adapters in `packages/providers/src/{google,calcom,calendly}`, worker wiring `apps/worker/src/index.ts:64-73`, API `api/calendar/**` |
| Firecrawl | A (optional) — SSRF guard `urlSafety.ts:6-78`, redirect:error, origin-confined pagination (`firecrawl.ts:48,85-87`) |
| Resend / SMTP | **B** — plain SMTP via nodemailer; send works, delivery-event webhook unconfigured (`docs/deployment/staging-environment-report-2026-09-08.md:94`). No `RESEND_*` in code. |
| PostHog | A — browser consent-aware analytics, worker `POSTHOG_API_KEY`, source-map upload, error capture |
| Cloudflare SaaS + Turnstile | A — custom hostnames adapter, signup challenge |
| Zapier | A — private app, 6 triggers/6 creates/3 searches over v1 API, Standard Webhooks signatures; own npm/Jest, Node ≥22 |
| CLI | A — HTTP-only v1 client, types from `publicApi/operations.ts` |
| MCP server | A — 18 business tools + ~40 partner tools, OAuth/API-key/partner-key auth, audit per call |

---

## 14. Security findings (severity)

| Severity | Finding | Evidence |
|---|---|---|
| **HIGH** | Superuser fallback: missing role password/env URL silently uses base `DATABASE_URL`, bypassing RLS. Production assertions protect admin/worker only; scripts and legacy env names may not be asserted. | `packages/db/src/client.ts:58-60,140-154`; `.github/workflows/ci.yml:75-86` |
| **HIGH (deployment)** | Docker/CI/e2e still filter `@lobbystack/*` packages that do not exist → builds/tests silently do nothing or fail. | `Dockerfile.admin:37,67`; `Dockerfile.worker:17,24`; `ci.yml:34,121,128,146`; `scripts/e2e-local.sh:132-148` |
| **MEDIUM** | Email verification opt-in (`REQUIRE_EMAIL_VERIFICATION !== "true"` allows sign-in). | `apps/admin/src/lib/auth.ts:414,424-428` |
| **MEDIUM** | Better Auth rate limits fall back to per-process memory without `REDIS_URL` (distributed bypass). | `auth.ts:209-215,506-511` |
| **MEDIUM** | Telnyx TeXML voice webhook accepts unsigned request with URL `?key=` secret (leaks via logs/referrers; weaker body integrity). | `telnyx/voice/route.ts:26`; `webhookSecurity.ts:40-45` |
| **MEDIUM** | No MFA/TOTP plugin for operators. | `auth.ts:369-407` |
| **LOW** | Development fallback secrets in code paths; safe if `NODE_ENV=production`, risky on misconfiguration. | `auth.ts:376`, `webhookTransport.ts:44`, `widget-keys.ts:118`, `verification-flow.ts:11` |
| **LOW** | Upload ceiling 500 MB, no visible per-business aggregate quota; content-type allowlist only (no magic-byte scan). | `packages/contracts/src/index.ts:66`; `uploads/content/route.ts:18-63` |
| **LOW / unverified** | Carrier webhook tenant lookups outside RLS transaction; tenantless auth outbox messages. | `carrier-webhooks.ts:20-21,74-77`; `auth.ts:246-250` |

**Verified security controls:** Twilio/Polar/OpenAI/Stripe/Instagram/Cal.com/Calendly signature verification; Telnyx Ed25519 (300 s tolerance) on SMS/status; Zod + UUID validation; upload allowlist + SHA-256 + declared/streamed length match; SSRF guard blocking private/loopback/metadata ranges and guarded DNS for outbound webhooks; CSRF origin/referer checks; HSTS; token routes `private, no-store`; telemetry redaction; webhook/outbox idempotency; DLQ; retention and restore drill tooling.

No destructive security tests were attempted.

---

## 15. Test and build results (exact commands, actual outcomes)

All commands were run from the repository root on Windows (`cmd.exe`/PowerShell), Node v24.18.0, pnpm 12.15.0.

| Command | Outcome | Notes |
|---|---|---|
| `pnpm --filter @Callivio/db exec vitest run` | **PASS** — 6 files, 28 tests | Run after the role-name fix. |
| `pnpm --filter @Callivio/admin exec vitest run <3 affected files>` | **PASS** — 3 files, 62 tests | OpenAI live, Twilio staff-first, partner layout. |
| `pnpm --filter @Callivio/db typecheck` | **PASS** | — |
| `pnpm --filter @Callivio/admin typecheck` | **PASS** | — |
| `pnpm --filter @Callivio/worker typecheck` | **PASS** | — |
| `pnpm typecheck:scripts` | **PASS** | — |
| `pnpm lint` | **PASS** — all workspaces Done; admin ESLint reports **27 problems (0 errors, 27 warnings)** | `LINT_EXIT=0`; warnings are autoFocus/no-img-element/exhaustive-deps/no-explicit-any categories |
| `pnpm typecheck` (full recursive) | **PASS** — all 11 packages + apps/worker + apps/admin + `typecheck:scripts` Done | `TYPECHECK_EXIT=0` |
| `pnpm test` (full, parallel with typecheck/lint/build) | **FAILED — infrastructure contention**, not code: `Failed to start forks worker … Timeout waiting for worker to respond` in `packages/telemetry`; no tests ran in that workspace. | Re-run in isolation required; see next row. |
| `pnpm test` (isolated re-run with `VITEST_MAX_THREADS=2`) | **FAILED — 1 real test failure**: `packages/telemetry/src/index.test.ts:83` expects `https://app.Callivio.com/demo/[redacted]…` but redaction returns `https://app.callivio.com/demo/[redacted]…`. Telemetry: 1 failed / 32 passed (33). Contracts: 10 passed. Other workspaces reported `Failed` only because `pnpm -r` aborted after the telemetry failure; their own results are not established by this run. `TEST_ISOLATED_EXIT=1` | Root cause: `new URL(...).toString()` in `packages/telemetry/src/index.ts:664-689` lowercases the hostname, while the test at `index.test.ts:85-105` hard-codes mixed-case `Callivio`. Pre-existing rebrand/case mismatch — **not fixed during this audit**, per the brief. |
| `pnpm build` | **FAILED — platform issue**: `apps/admin build: 'NODE_ENV' is not recognized as an internal or external command` (POSIX inline env in admin build script). All library packages (contracts, shared, telemetry, embed, jobs, db, providers, cli, domain, agent-core) built successfully before the failure. | Not a code defect; Windows shell incompatibility. |

> **Audit rule honoured:** no application code was changed to make an audit command pass. The role-name/env-case fixes recorded in Git commit `cffccf6` were part of the pre-audit deployment preparation, not made to satisfy an audit test.

---

## 16. Existing technical debt

1. **Incomplete rebrand** — LobbyStack names in Docker/CI/e2e/env/marketing/license; `@lobbystack/*` filters broken against `@Callivio/*` manifests.
2. **Dual TypeScript majors** (6 alias + 7) and Next/ESLint plugin version drift.
3. **POSIX-only build script** for admin; Windows builds fail.
4. **Superuser fallback** in role URL resolution (§14).
5. **Legacy database surface** — `legacy_convex_id` on 11+ tables, deprecated agent instruction columns, compatibility view for `receptionist_profiles`.
6. **Transitional CSS** in `globals.css:3-40` remapping legacy slate/teal classes with `!important`.
7. **Opt-in e2e/spec gates** (`WIDGET_E2E`, `DEMO_OPERATOR_E2E`, etc.) and 4 visual parity specs excluded by default; `agency.integration.test.ts` not included in `test:reliability`.
8. **CI aggregate gap** — `validate` job does not require `replacement` or `codeql`.
9. **Resend delivery webhook unconfigured**; S3/local storage split requires same-host deployment for local provider.
10. **Partner/white-label/affiliate/self-hosted code** present but out of the CALLIVIO AI business model — large surface to gate, not delete.

---

## 17. Features that should be preserved

- All tenant-scoped dashboard features: inbox, appointments, contacts, analytics, agents, knowledge, widget, billing, notifications, onboarding.
- Role-based RLS, composite FKs, outbox + DLQ, idempotency, webhook verification, rate limits, telemetry redaction, retention/restore tooling.
- GPT-Live delegation architecture, call controller, recording pipeline, voice eval scripts.
- Twilio + Telnyx adapters and both phone workflows (caller forwarding and new-number purchase).
- Polar billing, calendars, Firecrawl, SMTP, PostHog, Cloudflare/Turnstile, MCP, v1 API, CLI, Zapier.
- MIT LICENSE and third-party copyright notices **verbatim**.

---

## 18. Features that need modification (later prompts, with approval)

| Area | Change | Proposed prompt |
|---|---|---|
| Product identity | Replace remaining LobbyStack strings, fix Docker/CI/e2e package filters, update env defaults; keep LICENSE copyright as legally required | 02 |
| Build/deploy | Make admin build script cross-platform; fix CI env names and filters | 02 |
| Security | Make email verification mandatory; Redis-backed auth rate limits; restrict Telnyx query-secret fallback; add operator MFA | 03 |
| Tenancy | Remove silent superuser fallback outside explicitly privileged tooling; assert roles in all production processes | 03 |
| Business model | Gate/hide partner console, affiliate, white-label, platform keys, self-hosted licensing and self-hosted support catalog without deleting code | 04–06 |
| Design system | Introduce premium light tokens + white sidebar + blue/teal palette through `theme.css`, `surface.tsx`, `sidebar.tsx`; keep skeletons/empty states accessible | 07–12 |

---

## 19. Missing features (for the CALLIVIO AI product target)

- **No distinct AI receptionist product surface for salons/spas/beauty** — existing business profile is generic (services, staff, hours); industry-specific setup, intake forms and service catalogs for salons/spas are absent.
- **No lead-capture-first website widget experience** tailored to beauty/wellness (current widget is generic chat + lead form).
- **No dedicated `/calls` or `/messages` pages** — unified inbox only (intentional in current design; product decision needed).
- **No operator MFA.**
- **No Resend delivery-event tracking.**
- **No Google Calendar inbound webhook** (OAuth callbacks only; likely intentional).
- **No healthcare safeguards** — correctly deferred per brief.

---

## 20. Recommended implementation sequence for Prompts 02–06

| Prompt | Focus | Why first |
|---|---|---|
| **02 — Identity & build integrity** | Fix all `@lobbystack/*` → `@Callivio/*` in Dockerfiles/CI/e2e; fix `Callivio_*` env names; make admin build script cross-platform; update visible brand strings; add a parity check so stale names fail CI. | Nothing else is trustworthy until builds and CI actually exercise the code. |
| **03 — Security hardening** | Mandatory email verification; Redis-backed auth rate limits; tighten Telnyx TeXML secret; remove silent superuser fallback; operator MFA; wire `agency.integration.test.ts` into reliability suite. | Protects tenants before feature work. |
| **04 — Product-surface gating** | Feature-flag partner/affiliate/white-label/platform-key/self-hosted surfaces off by default for `CALLIVIO AI`; preserve code and data; ensure direct-SaaS onboarding path is the only default. | Aligns code with the chosen business model without destructive deletion. |
| **05 — Salon/spa domain model** | Add industry-specific services, staff, intake and booking rules on top of the existing generic catalog (no schema changes before a reviewed migration). | First product-specific value for the target market. |
| **06 — Verification baseline** | Make `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build` green on the target OS; run reliability + e2e with disposable DB; fix CI aggregate gate (`validate` must include `replacement`/`codeql`). | Creates a trustworthy baseline before the design work in 07–12. |

---

## Appendix A — Mermaid: call flow

```mermaid
sequenceDiagram
  participant C as Caller
  participant T as Twilio/Telnyx trunk
  participant O as OpenAI GPT-Live
  participant A as Admin webhook
  participant W as Worker
  participant D as Postgres (RLS)
  C->>T: dial business / forwarding number
  T->>O: SIP (TLS/SRTP)
  O->>A: live.transport.incoming (signed)
  A->>D: resolve business by SIP header + snapshot
  A->>O: accept session (agent voice/instructions)
  A->>W: /internal/live/attach
  W->>O: sideband WebSocket
  O->>W: delegation requests (booking, hours, message, transfer)
  W->>D: withBusinessTransaction (tenant context)
  W->>O: answers via session.commentary.append
  O->>C: spoken reply
  W->>D: finalize call, billed seconds, outbox jobs
```

## Appendix B — Mermaid: data/tenant boundary

```mermaid
flowchart LR
  U[Operator] --> A[Admin API]
  A --> OR[operatorRoute: UUID + businessId checks]
  OR --> TX[withBusinessTransaction]
  TX --> CTX[set_config app.user_id / business_id / actor_type]
  CTX --> PG[(Postgres: forced RLS + policies + DEFINER resolvers)]
  PG --> T1[Business A rows]
  PG --> T2[Business B rows - invisible to A]
```
