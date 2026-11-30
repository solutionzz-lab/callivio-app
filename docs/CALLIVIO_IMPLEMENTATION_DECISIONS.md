# CALLIVIO AI — Implementation Decisions Register (PROMPT 02/60)

> Product: **CALLIVIO AI** — "Every Call. Every Opportunity."
> Operator: **100Solutionz Lab**
> Status of this milestone: architecture validation and planning only. No source code, schema, migration, Git remote, or deployment change was made.

This register is the single source of truth for what is decided, what is merely proposed, what needs a business decision, what we assume, and what remains risky. Architecture documents in this milestone must not contradict it.

---

## 1. Confirmed decisions

These come from the product brief or from verified existing implementation that the brief explicitly preserves.

| # | Decision | Basis / evidence |
|---|---|---|
| CD-01 | Build on the existing monorepo; **do not rebuild** the application or replace its stack without documented justification. | Prompt 02 §1; audit §3–§4 |
| CD-02 | Preserve working functionality: dashboard, inbox, appointments, contacts, analytics, agents, knowledge, widget, onboarding, voice, billing, webhooks, jobs, MCP, v1 API. | Prompt 02 §1, §3; audit §5 (mostly Grade A) |
| CD-03 | Keep Next.js App Router admin + route handlers, role-specific PostgreSQL clients with RLS, transactional outbox + BullMQ worker, Redis, GPT-Live, and provider adapters. | `apps/admin`, `packages/db/src/client.ts:92-154`, `packages/db/src/outbox.ts:27-47`, `apps/worker/src/index.ts`, `packages/agent-core/src/**` |
| CD-04 | Multi-tenant SaaS with strict tenant isolation; tenant context must be transaction-local and server-derived. | Prompt 02 §3; `packages/db/src/rls/context.ts:3-16`, `packages/db/src/client.ts:92-110` |
| CD-05 | One phone number belongs to one business at a time and resolves to a business + AI agent. | Existing composite FKs `(businessId, agentId)` on `phoneNumbers`, `calls`, `conversations`, `widgetKeys`, `agentRules` — `packages/db/src/schema/index.ts:693,795,886,957,1060,1353` |
| CD-06 | Never trust client-provided `business_id` or `agent_id` for authorization; resolve server-side. | Existing `operatorRoute` checks (`apps/admin/src/lib/operator-request.ts:82-114`) and public API checks (`apps/admin/src/lib/public-api/http.ts:161-201`) |
| CD-07 | Provider webhooks must be signature-verified and idempotent. | Verified routes: OpenAI, Twilio, Telnyx (Ed25519), Polar, Stripe, Cal.com, Calendly, Instagram — audit §14 |
| CD-08 | Background jobs must preserve tenant context; durable side effects go through the outbox with dedupe keys. | `packages/db/src/outbox.ts:27-62`, `apps/worker/src/handlers.ts` |
| CD-09 | Same approved business knowledge must be reusable by phone AI and website chatbot; channel conversation histories stay separate and identifiable. | `packages/agent-core/src/capabilities.ts`, `packages/domain/src/snapshot.ts`, `conversations.channel` / `widgetVisitorId` |
| CD-10 | Product model is **direct subscription only**: no reseller, agency partner, white-label resale, software licensing, or self-hosted offering. Existing partner/affiliate/white-label/self-hosted code is **preserved but must be gated off by default**, not deleted. | Prompt 02 §2; audit §1, §16–§18 |
| CD-11 | First dedicated destination number for existing-number forwarding is included in the subscription; customer carrier forwarding charges are external to CALLIVIO. | Prompt 02 §8; no code change required |
| CD-12 | Subscription and usage are two separate financial categories and must be presented separately. | Prompt 02 §8; existing catalogs separate plan vs metered usage (`packages/shared/src/billing.ts:238-255,323-437`) |
| CD-13 | Do not finalize extra-minute charging behavior without approved business decision; do not invent final CALLIVIO prices or allowances. | Prompt 02 §8; current catalog values are legacy/current, not CALLIVIO-final |
| CD-14 | Initial market salons/spas; clinics deferred until healthcare safeguards are designed. | Prompt 02 §2 |
| CD-15 | No microservices merely for architectural appearance; prefer the existing modular monolith + worker. | Prompt 02 §3 |
| CD-16 | All diagrams must show actual architecture, with PROPOSED/FUTURE components explicitly labelled. | Prompt 02 §4 |
| CD-17 | LICENSE and third-party notices remain verbatim; LobbyStack copyright preserved. | Prompt 01 §2; `LICENSE:1-3`, `THIRD_PARTY_NOTICES.md:3-33` |
| CD-18 | This milestone creates documentation only; no UI redesign, no DB migration, no push, no new dependencies. | Prompt 02 §13 |

---

## 2. Proposed decisions (architectural direction, not yet authorized for implementation)

| # | Proposal | Rationale | Must be validated by |
|---|---|---|---|
| PD-01 | Fix all stale `@lobbystack/*` filters in Dockerfiles, CI and e2e scripts, and align `Callivio_*` env names, behind a CI parity guard. | Without this, builds/tests silently no-op (audit §14 HIGH). | Prompt 03 implementation + CI run |
| PD-02 | Make the admin build script cross-platform (avoid POSIX inline env syntax). | `pnpm build` currently fails on Windows (`'NODE_ENV' is not recognized`). | Build on target OS |
| PD-03 | Make email verification mandatory rather than env-opt-in. | Current `REQUIRE_EMAIL_VERIFICATION` default allows unverified sign-in (`apps/admin/src/lib/auth.ts:414,424-428`). | Security review + product approval |
| PD-04 | Keep auth rate limits Redis-backed in every production deployment. | Memory fallback is distributable-bypassable (`auth.ts:209-215`). | Infra config check |
| PD-05 | Tighten Telnyx TeXML webhook: restrict the `?key=` fallback strictly to TeXML fetch calls. | URL secret leaks via logs/referrers (`telnyx/voice/route.ts:26`). | Security review |
| PD-06 | Remove silent superuser fallback from role URL resolution for all production processes, not only admin/worker startup. | `roleDatabaseUrl` falls back to base URL when role password missing (`packages/db/src/client.ts:58-60`). | Tenant-isolation test suite |
| PD-07 | Add operator MFA. | No MFA plugin exists (`auth.ts:369-407`). | Product/security decision |
| PD-08 | Gate partner/affiliate/white-label/platform-key/self-hosted surfaces behind a deployment feature flag, defaulting off for CALLIVIO AI. | Aligns code with direct-SaaS model without deletion. | Product approval of flag names/scope |
| PD-09 | Introduce a salon/spa domain layer (industry-specific services, staff, intake, booking rules) on top of the existing generic catalog. | First product-specific value for target market. | Business approval of data model |
| PD-10 | Introduce premium LIGHT design through existing tokens/primitives (theme.css, surface.tsx, sidebar.tsx, globals.css), preserving skeletons/empty states and accessibility. | Prompt 02 §9; audit §6 control points. | Design approval in Prompts 07–12 |
| PD-11 | Separate dedicated screens for Call History, Call Recordings, Transcripts, Transfers, Leads, Invoices, Usage Reports, System Health by reusing existing components/APIs. | Proposed nav has more granularity than current unified inbox (`audit §6`). | IA approval |
| PD-12 | Add 80%/100% usage notification as an explicit product feature if not already present. | Current pool alerts exist for partners; direct-business thresholds need verification (`docs/providers/polar.md:273`). | Business approval of thresholds/channels |
| PD-13 | Wire `agency.integration.test.ts` into `test:reliability` and make `validate` CI job include `replacement` and `codeql`. | Current aggregate gate can be green while those are red (audit §15). | CI owner |
| PD-14 | Fix the telemetry redaction test expectation (mixed-case host vs `new URL().toString()` lowercase) rather than changing redaction behaviour. | Test expects `app.Callivio.com`; code normalizes to lowercase (`packages/telemetry/src/index.ts:664-689`, `index.test.ts:85`). | Prompt 03 |
| PD-15 | Evaluate a minimal metering ledger for usage-invoice line items that is independent of Polar's invoice layout, if the separate-invoice requirement cannot be met by Polar alone. | Prompt 02 §8 requires separate subscription/usage presentation. | Billing architecture review |

---

## 3. Decisions requiring business approval

These cannot be made by engineering.

| # | Question | Why it matters | Options |
|---|---|---|---|
| BA-01 | Final CALLIVIO plan names, prices and billing intervals. | No invented prices allowed; current Starter/Pro values are legacy. | Keep legacy values temporarily / define new catalog |
| BA-02 | Included AI minutes, SMS, chats and numbers per plan. | Determines metering and overage thresholds. | Legacy allowances / new allowances |
| BA-03 | Extra-minute charging behavior (block, overage, or prepaid top-up). | Prompt explicitly reserves this decision. | Any of the three |
| BA-04 | Whether the usage invoice is a separate invoice document or a separate section on one invoice. | Affects billing data model and customer communication. | Separate document / combined statement |
| BA-05 | Which telephony charges are passed through vs absorbed (extra numbers, SMS, transfers, carrier forwarding). | Affects margin and invoice lines. | Pass-through / absorbed / hybrid |
| BA-06 | Primary telephony provider for launch and target countries. | No final provider selection without verified technical + commercial evidence. | Twilio / Telnyx / dual |
| BA-07 | Whether human escalation is staff-first ring, message-only, or both. | Existing code supports Twilio staff-first; Telnyx does not. | Both / message-only / staff-first only |
| BA-08 | Do we offer warranty/healthcare claims handling at launch? | Clinics deferred; healthcare safeguards required first. | No / later phase |
| BA-09 | Names of the five admin platform roles/screens and who may access them. | Proposed ADMINISTRATION nav section needs authorization policy. | Define roles |
| BA-10 | Whether leads are a distinct entity or a view over contacts/conversations. | Affects proposed LEADS nav item. | New entity / view |
| BA-11 | Whether subscription/usage invoices need downloadable PDFs, and branding. | Not present in current code. | Yes/no |
| BA-12 | Timeline for retiring partner/white-label code vs keeping it gated indefinitely. | Affects maintenance burden. | Gate now / remove later |

---

## 4. Technical assumptions

| # | Assumption | Risk if false |
|---|---|---|
| TA-01 | Target deployment remains a container/long-running-worker platform (Railway/Dokploy/Docker Compose), not pure serverless. | Worker, SIP sideband, schedulers and drain-on-deploy cannot run on request-scoped functions. |
| TA-02 | PostgreSQL with pgvector and permission to create roles remains available. | RLS, embeddings and least-privilege model fail. |
| TA-03 | Redis remains available with AOF and `noeviction`. | Queues, rate limits, live-call locks and OTP verification fail. |
| TA-04 | OpenAI GPT-Live with SIP is available in the target region with the required project settings. | Phone AI cannot be delivered as designed. |
| TA-05 | Twilio and/or Telnyx accounts can be provisioned with SIP trunks/FQDN connections and regulatory bundles for target countries. | Number provisioning blocked in some countries. |
| TA-06 | Polar (or equivalent) can represent subscription + metered usage with the required separate presentation. | Billing architecture needs an additional ledger (PD-15). |
| TA-07 | SMTP provider supports verified sender domain with SPF/DKIM. | Auth and operational emails go to spam. |
| TA-08 | Existing RLS policies and composite FKs are complete enough to isolate tenants when roles are correctly configured. | Cross-tenant access possible. |
| TA-09 | The current 30-minute call cap and 5-minute reservation model are acceptable for salon/spa calls. | Business workflow mismatch. |
| TA-10 | Storage remains S3-compatible in multi-host deployments; local provider only on single host. | Recordings/uploads inaccessible across replicas. |

---

## 5. Open risks

| # | Risk | Severity | Mitigation direction |
|---|---|---|---|
| OR-01 | Silent superuser fallback bypasses RLS if role env vars are missing. | HIGH | PD-06 + startup asserts in all production processes |
| OR-02 | Stale `@lobbystack/*` filters make CI/builds meaningless. | HIGH | PD-01 + parity guard |
| OR-03 | Telemetry test failure and Windows build failure mean the baseline is not green. | MEDIUM | PD-02, PD-14, then Prompt 06 baseline |
| OR-04 | Partner/white-label code remains in the binary and could be reachable by URL. | MEDIUM | PD-08 gating + route tests |
| OR-05 | Telnyx implementation has documented untested paths. | MEDIUM | Verify with staging calls before launch; do not assume equivalence with Twilio |
| OR-06 | No final prices/allowances/overage decision. | MEDIUM | BA-01..BA-05 before pricing UI/metering finalization |
| OR-07 | Salon/spa domain model does not exist. | MEDIUM | PD-09 after approval |
| OR-08 | No operator MFA; email verification opt-in. | MEDIUM | PD-03, PD-07 |
| OR-09 | Resend delivery tracking unconfigured; SMTP-only. | LOW | Confirm provider choice with business |
| OR-10 | Incomplete e2e coverage (gated specs, `validate` gap). | LOW/MEDIUM | PD-13 |

---

## 6. Traceability to milestone prompts

| Prompt | Decisions it must respect |
|---|---|
| 03 — Identity & build integrity | CD-17, PD-01, PD-02, PD-14, OR-02, OR-03 |
| 04 — Security hardening | CD-04, CD-06, CD-07, PD-03..PD-07, OR-01, OR-08 |
| 05 — Product-surface gating | CD-10, PD-08, BA-12, OR-04 |
| 06 — Baseline verification | PD-13, OR-03, TA-01..TA-10 |
| 07–12 — Light design introduction | PD-10, PD-11, CD-18 |
| Later — Salon/spa domain | PD-09, BA-08, BA-10 |
| Later — Billing finalization | CD-11..CD-13, BA-01..BA-05, BA-11, PD-15 |

## 7. Source-verified corrections to the Prompt 01 audit

Prompt 02 required verifying the audit against source. The following corrections were found and applied in the architecture documents (source wins over the audit where they differ):

| # | Audit statement | Source-verified correction |
|---|---|---|
| SV-01 | "6-step onboarding" | 7 authoritative direct stages in `packages/shared/src/onboardingStages.ts:28`; 6 is the progress-dot count (`:99-106`) |
| SV-02 | Railway described as current deployment target | Production/staging moved to **Dokploy** on 2026-10-21; Railway is a frozen rollback (`docs/deployment/dokploy.md:3`, `railway.md:3-7`) |
| SV-03 | "~40 partner MCP tools" | Only 18 business tools verified at `apps/admin/src/lib/mcp/tools.ts:161-400`; partner tools are gated |
| SV-04 | Carrier audio and `live.transport.incoming` drawn as one arrow | Signalling webhook and direct carrier→OpenAI SIP audio are distinct paths (`openai/live/route.ts:24-34`, `docs/voice/runtime.md:87-97`) |
| SV-05 | Number inventory implied single-provider | Per-country routing via `TELEPHONY_NUMBERS` (`packages/providers/src/telephony/config.ts:25-47`) |
| SV-06 | Public `rescheduleAppointment` cited at `booking.ts:702` | `:702` is the `InTransaction` variant; public function is at `:662` |
| SV-07 | Composite FK list incomplete | Also on `onboardingNumberClaimEvents` (`schema/index.ts:716`), `knowledgeDocuments` (`:1191`), `knowledgeSnippets` (`:1228`), `agentKnowledgeExclusions` (`:1246`), `instagram_accounts` (`cli.ts:281`) |
| SV-08 | Polar webhook implied raw DB outside tenant scope | Uses `withDispatcherTransaction` read (`:110-112`) then `withBusinessTransaction` write (`:128`) |
| SV-09 | Audit omitted Free plan's 2 outbound attempts and 2¢ overage rates | `packages/shared/src/billing.ts:351,375-376,393-394` |
| SV-10 | 80%/100% notifications implied generally available | Partner-scoped only (`businessAllowanceAlerts.ts:134-136`); direct Starter/Pro alerts absent |
| SV-11 | "12 retries" | 12 total attempts with 5-second exponential backoff (`packages/jobs/src/index.ts:83`); no durable failed `sync_status` (`handlers.ts:327-333`) |
| SV-12 | All declared billing events synced | `billing.ai_sms_segments` and `billing.chat_ai_tokens` declared but never synced; only three usage kinds accepted (`handlers.ts:311-313`) |

No implementation work for any of these decisions has been performed in Prompt 02.

## 8. Design system decisions introduced in Prompt 03

| # | Decision | Status | Notes |
|---|---|---|---|
| DS-01 | Premium light theme is the default; dark mode remains available through the existing toggle. | Implemented | `defaultTheme="light"` in `apps/admin/src/app/base-providers.tsx`; dark tokens adjusted for contrast |
| DS-02 | Centralized semantic tokens in `apps/admin/app/theme.css`; components keep using semantic classes. | Implemented | Primary `#2563eb`, teal accent `#0d9488`, app background `#f8fafc`, white sidebar/surfaces |
| DS-03 | Temporary text-based CALLIVIO AI lockup; no fake logo asset, no reuse of LobbyStack assets. | Implemented | `apps/admin/src/components/brand/callivio-brand.tsx`, replaceable later |
| DS-04 | Parent attribution is subtle: "Powered by 100Solutionz Lab" in the sidebar footer only. | Implemented | Hidden when the sidebar is collapsed |
| DS-05 | Navigation uses approved groups but only real, capability-checked routes; no placeholder pages. | Implemented | Overview / AI Receptionist / Customers / Appointments / Knowledge / Analytics / Billing / Settings |
| DS-06 | Existing `/workspace/billing` is exposed in the root navigation for direct businesses. | Implemented | Still gated by the `billing` capability; partner-only billing behavior unchanged |
| DS-07 | Existing component library and routing are reused; no new UI dependency or duplicate library. | Implemented | Only two small brand presentation components added |
| DS-08 | Visible focus ring and reduced-motion support added globally. | Implemented | See `theme.css` `@layer base` |
| DS-09 | Type scale, spacing scale, radius and shadow scale stay unchanged. | Confirmed | Existing `type-*` utilities and 4px grid preserved |
| DS-10 | Dedicated Call History/Recordings/Transcripts/Transfers/Leads/Invoices/Administration screens remain PROPOSED. | Deferred | No routes exist; Prompt 03 must not create fake destinations |
| DS-11 | Final brand asset and premium visual QA across all modules remain future work. | Proposed | Prompt 03 only changes shell/tokens; module-level redesign is later |
| DS-12 | Fixed one pre-existing stale import (`lobbystackDiscoverySkill` → `CallivioDiscoverySkill`) that blocked the production build. | Implemented | Not caused by the design work; minimal unblock, no behavior change |
| DS-13 | Social-card generation now falls back to a generated background when a cover image is missing, and the card label reads CALLIVIO. | Implemented | Prevents one missing legacy asset from failing all 950 static pages |

## 9. Authentication and onboarding decisions introduced in Prompt 04

| # | Decision | Status | Notes |
|---|---|---|---|
| AU-01 | Keep Better Auth, existing sessions, cookie settings, OTP plugin and protected-route rules. | Confirmed | No auth rebuild |
| AU-02 | Signup collects full name and confirm password; name is sent to the real sign-up endpoint. | Implemented | Confirm is client-side validation only |
| AU-03 | Password fields have an accessible show/hide toggle using existing InputGroup primitives. | Implemented | Lucide icons, translated labels |
| AU-04 | Auth pages show the CALLIVIO product lockup beneath deployment branding, except partner hosts. | Implemented | Uses Prompt 03 `CallivioBrandMark` |
| AU-05 | Email verification remains implemented but opt-in until SMTP and product approval are confirmed. | Pending decision | PD-03; not simulated |
| AU-06 | Remember-me is not added because the current Better Auth flow has no verified long-lived session option. | Deferred | Documented, not faked |
| AU-07 | Business type is a shared, extensible catalog and is persisted through existing business APIs. | Implemented | No hardcoded label in components |
| AU-08 | Onboarding progress label and dots remain backend-driven; no parallel client status model. | Implemented | Stage stored on the business row |
| AU-09 | Phone provisioning remains explicit-claim only; forwarding setup stays distinct and no shared destination number was added. | Confirmed | Existing Twilio/Telnyx abstraction preserved |
| AU-10 | Full Step 1 field set and dedicated review screen remain pending schema/API verification. | Pending | Documented in `CALLIVIO_BUSINESS_ONBOARDING.md` |
| AU-11 | No schema, migration, membership model or Git remote change was made. | Confirmed | — |

Prompt 04 documentation: `docs/CALLIVIO_AUTHENTICATION.md`, `docs/CALLIVIO_BUSINESS_ONBOARDING.md`.

## 10. Business dashboard decisions introduced in Prompt 05

| # | Decision | Status | Notes |
|---|---|---|---|
| DB-01 | Reuse `/api/analytics` and `/api/usage` rather than build a parallel aggregation service. | Implemented | `getAnalytics` already tenant-scoped, timezone-aware and tested |
| DB-02 | Date presets convert business calendar days to instants in the business timezone. | Implemented | Uses existing `analytics-range.ts` helpers |
| DB-03 | Unavailable metrics show an honest `—`, never zero. | Implemented | Unique callers and leads explicitly not yet tracked |
| DB-04 | Usage card uses the monthly allowance period, not the selected dashboard range. | Implemented | Labelled clearly to avoid misleading aggregation |
| DB-05 | Outcome bars use existing SQL classification; no new outcome guesses. | Implemented | Completed/transferred/live/missed from `getAnalytics` |
| DB-06 | Peak calling times and advanced recent-call filtering remain out of scope. | Deferred | Documented, not faked |
| DB-07 | Subscription name/renewal remain on Billing because `/api/usage` intentionally omits plan data. | Confirmed | Avoids leaking partner billing into a general overview |
| DB-08 | Existing realtime invalidation and all prior dashboard sections are preserved. | Confirmed | No duplicate chart or data layer added |

Prompt 05 documentation: `docs/CALLIVIO_BUSINESS_DASHBOARD.md`.

## 11. AI receptionist management decisions introduced in Prompt 06

| # | Decision | Status | Notes |
|---|---|---|---|
| AR-01 | Reuse the existing agent model, APIs, voice dialog and test playground. | Confirmed | No replacement provider or duplicated UI |
| AR-02 | `listAgents` now returns voice, greeting and last completed call in one tenant-scoped query. | Implemented | Avoids N+1 on the management list |
| AR-03 | Setup guide status derives from saved backend state only. | Implemented | No local-only completion flags |
| AR-04 | No manual activation switch is shown. | Confirmed | Lifecycle is plan-driven paused + archive; a real enum/API would be required |
| AR-05 | Voice options and previews come from the existing shared catalog and real MP3 assets. | Confirmed | No invented voice ids |
| AR-06 | Personality preset, custom instructions, after-hours greeting, speed/style and version history remain pending backend support. | Deferred | Documented, not faked |
| AR-07 | Transfer destinations remain E.164 validated and carrier/plan checked. | Confirmed | Existing implementation preserved |
| AR-08 | Test mode remains the existing real sandbox. | Confirmed | No fake test calls or side effects |

Prompt 06 documentation: `docs/CALLIVIO_AI_RECEPTIONIST_MANAGEMENT.md`, `docs/CALLIVIO_AGENT_CONFIGURATION.md`, `docs/CALLIVIO_AGENT_TESTING.md`.

## 12. Knowledge base decisions introduced in Prompt 07

| # | Decision | Status | Notes |
|---|---|---|---|
| KB-01 | Reuse the existing knowledge documents/chunks/snippets, search service and worker jobs. | Confirmed | No parallel retrieval pipeline or new tables |
| KB-02 | Overview metrics are computed from existing sources and embedding-status APIs. | Implemented | No new aggregation endpoint |
| KB-03 | Source-table search/filtering is client-side over already tenant-scoped rows. | Implemented | No new query endpoint |
| KB-04 | FAQ categories are stable tags in a shared catalog, not a new taxonomy table. | Implemented | Generic, not salon-specific |
| KB-05 | Retrieval test returns passages only, never a generated answer. | Implemented | Clearly labelled preview; no fabricated sources |
| KB-06 | Business information remains in its existing settings page; knowledge page links to it. | Confirmed | No duplicate business profile |
| KB-07 | Processing history, versioning and generated-answer playground remain pending. | Deferred | Documented in the knowledge docs |
| KB-08 | SSRF/crawl safeguards are preserved as-is; known TOCTOU and result-URL gaps are documented. | Confirmed | No silent security change |

Prompt 07 documentation: `docs/CALLIVIO_KNOWLEDGE_BASE.md`, `docs/CALLIVIO_DOCUMENT_PROCESSING.md`, `docs/CALLIVIO_WEBSITE_IMPORT.md`, `docs/CALLIVIO_KNOWLEDGE_RETRIEVAL.md`, `docs/CALLIVIO_KNOWLEDGE_SECURITY.md`.

## 13. Services and appointments decisions introduced in Prompt 08

| # | Decision | Status | Notes |
|---|---|---|---|
| BA-01 | Service categories are a nullable column with a shared stable-id catalog, not a separate taxonomy table. | Implemented | Migration 0219 |
| BA-02 | Service search/filter operates on already tenant-scoped catalog data. | Implemented | No new endpoint |
| BA-03 | Manual status transitions are confirmed → completed/no_show and pending/syncing → confirmed. | Implemented | Server-validated, audited, operator-only |
| BA-04 | Cancel, reschedule, availability, calendar sync and AI booking tools remain unchanged. | Confirmed | Existing mature implementation preserved |
| BA-05 | Buffer time, lead time, categories CRUD, check-in status, drag-and-drop calendar remain pending. | Deferred | Documented in the booking docs |
| BA-06 | Calendar providers are exposed with their real capabilities only. | Confirmed | Google webhook gap and Calendly reschedule gap documented |
| BA-07 | No notification channel or provider was added. | Confirmed | Existing confirmation/reminder jobs preserved |

Prompt 08 documentation: `docs/CALLIVIO_SERVICES_MANAGEMENT.md`, `docs/CALLIVIO_APPOINTMENT_ARCHITECTURE.md`, `docs/CALLIVIO_AVAILABILITY_ENGINE.md`, `docs/CALLIVIO_CALENDAR_INTEGRATIONS.md`, `docs/CALLIVIO_BOOKING_AI_INTEGRATION.md`, `docs/CALLIVIO_BOOKING_SECURITY.md`.

Prompt 03 documentation: `docs/CALLIVIO_DESIGN_SYSTEM.md`. No business logic, schema, migration, provider, or Git remote change was made.

## 14. CRM decisions introduced in Prompt 09

| # | Decision | Status | Notes |
|---|---|---|---|
| CR-01 | Leads are a view over contacts using a validated stage field, not a new entity. | Implemented | Follows the view option of open BA-10; no duplicate customer rows |
| CR-02 | Dashboard contact deletion becomes safe archive, with restore via PATCH. | Implemented | Historical calls/chats/appointments keep their contact |
| CR-03 | Contact notes are a new tenant table with author and audit entry, internal only. | Implemented | Migration 0220 |
| CR-04 | Overview metrics count real rows; unavailable metrics are omitted, not estimated. | Implemented | No spending or lifetime-value metrics invented |
| CR-05 | CSV export is capped, audited and protected against formula injection. | Implemented | No transcripts or recordings exported |
| CR-06 | The only caller-facing CRM signal is a returning-customer boolean from the verified phone. | Implemented | No notes, names or other customer details reach the agent |
| CR-07 | Segments are dynamic filters, not saved definitions. | Implemented | No marketing automation added |
| CR-08 | Follow-up reminders are stored as dates only; no delivery job was added. | Deferred | Avoids claiming undelivered reminders |
| CR-09 | Existing contact/call/webhook identity matching stays unchanged. | Confirmed | Idempotent retries and tenant-only matching preserved |
| CR-10 | Migration grants support both current and legacy role names. | Implemented | Local dev database still has `lobbystack_*` roles |

Prompt 09 documentation: `docs/CALLIVIO_CRM_ARCHITECTURE.md`, `docs/CALLIVIO_CONTACT_MANAGEMENT.md`, `docs/CALLIVIO_CUSTOMER_TIMELINE.md`, `docs/CALLIVIO_LEAD_MANAGEMENT.md`, `docs/CALLIVIO_CRM_AI_INTEGRATION.md`, `docs/CALLIVIO_CRM_SECURITY.md`.

## 15. Call management decisions introduced in Prompt 10

| # | Decision | Status | Notes |
|---|---|---|---|
| CM-01 | The Inbox stays the unified conversation surface; a separate `/calls` section reuses the same call detail component. | Implemented | No duplicate call-processing engine |
| CM-02 | Call-history filters are applied in the tenant-scoped list query, not in the browser. | Implemented | `listCalls` extended with date/status/direction/agent/outcome/category/sort |
| CM-03 | Call categories map to stored status, disposition and transfer state; nothing is inferred. | Implemented | Documented in `CALLIVIO_CALL_LIFECYCLE.md` |
| CM-04 | AI summaries are labelled as generated and shown beside verified outcomes. | Implemented | Existing one-time summary persistence preserved |
| CM-05 | Recording playback stays behind the existing signed authenticated proxy. | Confirmed | No public URLs or provider recording API added |
| CM-06 | Call CSV export is capped, audited and formula-injection safe. | Implemented | No recordings or full transcripts exported |
| CM-07 | Transcript segment timestamps are not stored, so seek-to-segment is not offered. | Deferred | Sequence numbers and an honest note are shown instead |
| CM-08 | Cross-provider webhook event ordering is not claimed. | Deferred | Existing signature checks, unique keys and guarded completion retained |
| CM-09 | No manual summary regeneration, sentiment score or AI classification for billing/compliance. | Deferred | Avoids unverified claims |

Prompt 10 documentation: `docs/CALLIVIO_CALL_MANAGEMENT.md`, `docs/CALLIVIO_CALL_LIFECYCLE.md`, `docs/CALLIVIO_RECORDING_MANAGEMENT.md`, `docs/CALLIVIO_TRANSCRIPT_SYSTEM.md`, `docs/CALLIVIO_CONVERSATION_INTELLIGENCE.md`, `docs/CALLIVIO_CALL_SECURITY.md`.

## 16. Phone number decisions introduced in Prompt 11

| # | Decision | Status | Notes |
|---|---|---|---|
| PN-01 | A dedicated business-level `/phone-numbers` section is added; the agent channel page stays in place. | Implemented | No duplicate number model |
| PN-02 | Forwarding status is Connected only after a real detected call; manual confirmation is verification pending. | Implemented | `getNumberForwardingStatus` |
| PN-03 | Number activity is derived from claim records and stored number timestamps. | Implemented | No synthetic events |
| PN-04 | New-number acquisition reuses the signed-offer chooser with an explicit review step. | Implemented | No purchase without confirmation |
| PN-05 | Assignment changes use the existing tenant-safe `PUT /api/agents/channels`; release schedules reclaim. | Confirmed | No direct DB writes from UI |
| PN-06 | Telnyx staff-first remains unavailable; Twilio-only behavior is documented. | Confirmed | Provider differences preserved |
| PN-07 | First number remains included in the subscription; no new pricing invented. | Confirmed | CD-11 preserved |
| PN-08 | No live carrier purchase or test call was performed. | Blocked by provider configuration | Adapter tests use mocks only |
| PN-09 | Per-number last-call field is not stored; forwarding detection time is shown instead. | Deferred | Avoids fabricating association |

Prompt 11 documentation: `docs/CALLIVIO_PHONE_NUMBER_MANAGEMENT.md`, `docs/CALLIVIO_EXISTING_NUMBER_FORWARDING.md`, `docs/CALLIVIO_NUMBER_PROVISIONING.md`, `docs/CALLIVIO_INBOUND_ROUTING.md`, `docs/CALLIVIO_TELEPHONY_PROVIDER_CAPABILITIES.md`, `docs/CALLIVIO_PHONE_NUMBER_BILLING.md`, `docs/CALLIVIO_PHONE_NUMBER_SECURITY.md`.

## 17. Billing decisions introduced in Prompt 12

| # | Decision | Status | Notes |
|---|---|---|---|
| BL-01 | Polar is the only direct-billing provider; Stripe Connect remains partner-only. | Confirmed | No Stripe direct checkout added |
| BL-02 | Billing sub-pages are added under the existing `/workspace/billing` route; the original Billing and Usage screens stay intact. | Implemented | Shared section nav only |
| BL-03 | Invoice history reads provider-confirmed `billingTransactions`; no local invoice generation. | Implemented | Provider URLs opened securely |
| BL-04 | Payment methods are managed only through the Polar-hosted portal. | Implemented | No card data or tokens in CALLIVIO |
| BL-05 | Measured usage stays separate from invoiced usage; no unapproved overage charge. | Confirmed | CD-12/CD-13 preserved |
| BL-06 | First dedicated destination number remains included; no new number charge invented. | Confirmed | CD-11 preserved |
| BL-07 | Final prices, allowances, overage, invoice format and PDF policy remain pending. | Requires commercial approval | BA-01..BA-05, BA-11 |
| BL-08 | No live charge, checkout or refund was performed in development or tests. | Confirmed | Provider suites use mocks |

Prompt 12 documentation: `docs/CALLIVIO_SUBSCRIPTION_ARCHITECTURE.md`, `docs/CALLIVIO_PAYMENT_INTEGRATION.md`, `docs/CALLIVIO_USAGE_METERING.md`, `docs/CALLIVIO_USAGE_BILLING.md`, `docs/CALLIVIO_INVOICE_MANAGEMENT.md`, `docs/CALLIVIO_SUBSCRIPTION_ENTITLEMENTS.md`, `docs/CALLIVIO_BILLING_SECURITY.md`.

## 18. Notification decisions introduced in Prompt 13

| # | Decision | Status | Notes |
|---|---|---|---|
| NF-01 | The existing bell, customer notification and operator alert systems remain separate. | Confirmed | No duplicate notification engine |
| NF-02 | A full notification page reuses the bell API; filtering is client-side over its bounded result. | Implemented | No synthetic history |
| NF-03 | Communication log reads real `messages` rows; bodies are admin-only. | Implemented | New tenant-scoped API |
| NF-04 | Templates and reminder settings are read-only views of system-managed behavior. | Implemented | No fake editing controls |
| NF-05 | No WhatsApp integration exists; none is displayed or simulated. | Confirmed | Future integration required |
| NF-06 | No new messaging provider, marketing campaign or pricing rule was introduced. | Confirmed | BA-05 unchanged |
| NF-07 | Custom reminder intervals and business-authored templates remain pending. | Deferred | Need product/compliance approval |

Prompt 13 documentation: `docs/CALLIVIO_NOTIFICATION_ARCHITECTURE.md`, `docs/CALLIVIO_EMAIL_NOTIFICATIONS.md`, `docs/CALLIVIO_SMS_NOTIFICATIONS.md`, `docs/CALLIVIO_APPOINTMENT_REMINDERS.md`, `docs/CALLIVIO_MESSAGE_TEMPLATES.md`, `docs/CALLIVIO_COMMUNICATION_LOG.md`, `docs/CALLIVIO_NOTIFICATION_SECURITY.md`.

## 19. Analytics decisions introduced in Prompt 14

| # | Decision | Status | Notes |
|---|---|---|---|
| AN-01 | `/api/analytics` stays the single source for call metrics; no parallel call aggregation. | Confirmed | DB-01 preserved |
| AN-02 | `/analytics` becomes a tabbed hub that embeds the existing LiveAnalyticsSurface. | Implemented | Existing component/tests unchanged |
| AN-03 | One additional business-metrics endpoint supplies CRM, appointment and service counts missing from `getAnalytics`. | Implemented | Tenant-scoped, no call duplication |
| AN-04 | Call-to-appointment attribution is not available, so booking conversion is not shown. | Blocked by missing source data | No `callId` on appointments |
| AN-05 | Revenue and customer LTV are not calculated; no price snapshot exists at booking time. | Deferred | Avoids estimates |
| AN-06 | No AI quality score; only transparent operational counts are shown. | Confirmed | No invented classification confidence |
| AN-07 | CSV report export is capped, audited and formula-injection safe; PDF is pending. | Implemented | CSV only |
| AN-08 | Saved and scheduled reports are not implemented. | Deferred | No schema/job/recipient verification |
| AN-09 | `last7` and `last90` presets use business calendar days. | Implemented | Added to shared range helpers |

Prompt 14 documentation: `docs/CALLIVIO_ANALYTICS_ARCHITECTURE.md`, `docs/CALLIVIO_CALL_ANALYTICS.md`, `docs/CALLIVIO_AI_PERFORMANCE_ANALYTICS.md`, `docs/CALLIVIO_APPOINTMENT_ANALYTICS.md`, `docs/CALLIVIO_CUSTOMER_ANALYTICS.md`, `docs/CALLIVIO_USAGE_ANALYTICS.md`, `docs/CALLIVIO_REPORTING_SYSTEM.md`, `docs/CALLIVIO_ANALYTICS_SECURITY.md`.

## 20. Team and RBAC decisions introduced in Prompt 15

| # | Decision | Status | Notes |
|---|---|---|---|
| TM-01 | Existing Better Auth, memberships, role ranks and capabilities remain the only authorization source. | Confirmed | No second user system |
| TM-02 | `/team` is a dedicated management surface; `/workspace/team` stays intact. | Implemented | Shared APIs |
| TM-03 | Dashboard role changes use the existing protected transaction; owner assignment is rejected. | Implemented | Final-owner guard preserved |
| TM-04 | Resend rotates the invitation token and queues a new provider email. | Implemented | Old link stops working |
| TM-05 | Team mutations write safe audit events; acceptance is audited too. | Implemented | No tokens in audit |
| TM-06 | Custom roles and ownership transfer are not implemented. | Deferred | Need escalation safeguards |
| TM-07 | Removed members lose access through per-request membership checks, not explicit session revocation. | Partially implemented | Better Auth session revocation not wired to membership removal |
| TM-08 | No seat pricing or member limit was introduced. | Confirmed | One subscription per business |
| TM-09 | Built-in `scheduler` maps to the requested Manager template; `viewer` to Viewer/Staff read-only. | Confirmed | No invented roles |

Prompt 15 documentation: `docs/CALLIVIO_TEAM_MANAGEMENT.md`, `docs/CALLIVIO_ROLE_ARCHITECTURE.md`, `docs/CALLIVIO_PERMISSION_MATRIX.md`, `docs/CALLIVIO_TEAM_INVITATIONS.md`, `docs/CALLIVIO_MEMBERSHIP_SECURITY.md`, `docs/CALLIVIO_TEAM_AUDIT_LOGGING.md`.

## 21. Security Center decisions introduced in Prompt 16

| # | Decision | Status | Notes |
|---|---|---|---|
| SC-01 | Existing Better Auth, RBAC, RLS, SecretBox and webhook validation are reused. | Confirmed | No competing security system |
| SC-02 | `/security` is a read-first Security Center with audit, sessions and privacy tabs. | Implemented | Setup capability required |
| SC-03 | New audit events go through a central service with metadata scrubbing. | Implemented | Existing producers remain |
| SC-04 | Session tokens never leave the server; users can revoke other sessions. | Implemented | Provider endpoint used |
| SC-05 | Privacy requests are records only; no immediate export/deletion occurs. | Implemented | Avoids irreversible action without workflow |
| SC-06 | Retention policy is read-only until business/legal approval. | Deferred | No invented durations |
| SC-07 | TOTP MFA, recovery codes and explicit session enumeration for other users are not implemented. | Not supported by current provider/model | Passkeys remain the second factor |
| SC-08 | Database-level audit immutability is not yet enforced. | Deferred | Requires grant migration review |
| SC-09 | No compliance certification is claimed. | Confirmed | GDPR/HIPAA/SOC2/PCI require independent verification |

Prompt 16 documentation: `docs/CALLIVIO_SECURITY_CENTER.md`, `docs/CALLIVIO_AUDIT_LOGGING.md`, `docs/CALLIVIO_SESSION_SECURITY.md`, `docs/CALLIVIO_MFA_IMPLEMENTATION.md`, `docs/CALLIVIO_API_CREDENTIAL_SECURITY.md`, `docs/CALLIVIO_PRIVACY_DATA_MANAGEMENT.md`, `docs/CALLIVIO_DATA_RETENTION_POLICY.md`, `docs/CALLIVIO_SENSITIVE_DATA_PROTECTION.md`, `docs/CALLIVIO_WEBHOOK_SECURITY.md`, `docs/CALLIVIO_SECURITY_TESTING.md`.

## 22. Integrations Hub decisions introduced in Prompt 17

| # | Decision | Status | Notes |
|---|---|---|---|
| IH-01 | The hub reads existing integration data; no new provider connection framework was added. | Implemented | No competing OAuth model |
| IH-02 | Health is derived from stored local state, not live provider probes. | Implemented | Explicitly labeled in UI and docs |
| IH-03 | Google Calendar remains partial: no webhook or booking-change reconciliation. | Confirmed | Documented, not simulated |
| IH-04 | Cal.com and Calendly are credential-gated but fully implemented in code. | Confirmed | Env config required |
| IH-05 | WhatsApp is not displayed as connectable. | Confirmed | No adapter exists |
| IH-06 | Webhooks and API keys stay on their existing pages; hub links to them. | Implemented | No duplicate management |
| IH-07 | Zapier remains an external private-invite integration using the v1 API. | Confirmed | No new connector |
| IH-08 | Uniform webhook size/rate/replay middleware is deferred. | Deferred | Avoid breaking provider retries |

Prompt 17 documentation: `docs/CALLIVIO_INTEGRATIONS_HUB.md`, `docs/CALLIVIO_INTEGRATION_ARCHITECTURE.md`, `docs/CALLIVIO_GOOGLE_CALENDAR_INTEGRATION.md`, `docs/CALLIVIO_CALCOM_INTEGRATION.md`, `docs/CALLIVIO_CALENDLY_INTEGRATION.md`, `docs/CALLIVIO_TELEPHONY_INTEGRATIONS.md`, `docs/CALLIVIO_COMMUNICATION_INTEGRATIONS.md`, `docs/CALLIVIO_ZAPIER_MCP_INTEGRATION.md`, `docs/CALLIVIO_WEBHOOK_MANAGEMENT.md`, `docs/CALLIVIO_INTEGRATION_HEALTH.md`, `docs/CALLIVIO_INTEGRATION_SECURITY.md`.

## 23. Website chat widget decisions introduced in Prompt 18

| # | Decision | Status | Notes |
|---|---|---|---|
| WG-01 | The existing embed loader and `ToolLoopAgent` are reused; no second chat engine. | Confirmed | CD-09 preserved |
| WG-02 | `/business/chat-widget` is a dedicated hub; per-agent widget settings stay available. | Implemented | Shared APIs |
| WG-03 | Installation snippet uses the actual configured application origin, never an invented production URL. | Implemented | `APP_BASE_URL` or request host |
| WG-04 | Visitor `messageId` is stored as the inbound provider reference to avoid duplicate messages on retries. | Implemented | Existing unique provider id |
| WG-05 | Origin verification means request-time allowlist enforcement, not invented DNS verification. | Confirmed | Documented |
| WG-06 | Self-service appointment changes remain unavailable in web chat; requests go to the team. | Confirmed | No trusted caller phone |
| WG-07 | No new chat pricing, message limits or overage charges. | Confirmed | Usage metered per existing rules |
| WG-08 | Per-widget analytics, lead alerts and file uploads remain pending. | Deferred | Requires product decisions |

Prompt 18 documentation: `docs/CALLIVIO_WEBSITE_CHAT_WIDGET.md`, `docs/CALLIVIO_WIDGET_INSTALLATION.md`, `docs/CALLIVIO_WIDGET_SECURITY.md`, `docs/CALLIVIO_WIDGET_CONFIGURATION.md`, `docs/CALLIVIO_WEB_CONVERSATION_ENGINE.md`, `docs/CALLIVIO_WEB_LEAD_CAPTURE.md`, `docs/CALLIVIO_WEB_HUMAN_HANDOVER.md`, `docs/CALLIVIO_WIDGET_ANALYTICS.md`, `docs/CALLIVIO_WIDGET_USAGE_METERING.md`, `docs/CALLIVIO_WIDGET_TESTING.md`.


## 24. Unified Inbox decisions introduced in Prompt 19

| # | Decision | Status | Notes |
|---|---|---|---|
| UI-01 | The existing /inbox route is extended; no parallel inbox or CRM is created. | Implemented | Calls, chats, texts and Instagram keep their source records |
| UI-02 | Assignment, status, unread and priority live in separate team metadata tables. | Implemented | Migration 0222 with tenant RLS |
| UI-03 | Internal notes live only in inbox_conversation_events and never enter customer messages or transcripts. | Implemented | Staff-only API and UI tab |
| UI-04 | Status transitions are validated; call completion does not resolve a conversation. | Implemented | Manual staff action only |
| UI-05 | AI assistance reads saved summaries and intents; staff review suggestions before sending. | Implemented | No automatic send and no provider call in this path |
| UI-06 | Email and WhatsApp are not shown as inbox channels. | Confirmed | No adapter or message store exists |
| UI-07 | Existing SSE realtime channels deliver inbox changes; the ready event refetches after reconnect. | Implemented | No new WebSocket layer |
| UI-08 | Outbound replies stay on the existing channel APIs with consent checks. | Confirmed | No fake delivery |
| UI-09 | Avg response and resolution times are not shown because no reliable metric exists. | Deferred | Counts only in inbox analytics |

Prompt 19 documentation: `docs/CALLIVIO_UNIFIED_INBOX.md`, `docs/CALLIVIO_OMNICHANNEL_ARCHITECTURE.md`, `docs/CALLIVIO_CONVERSATION_MODEL.md`, `docs/CALLIVIO_INBOX_ASSIGNMENT.md`, `docs/CALLIVIO_INBOX_LIFECYCLE.md`, `docs/CALLIVIO_INTERNAL_NOTES.md`, `docs/CALLIVIO_AI_CONVERSATION_ASSISTANCE.md`, `docs/CALLIVIO_REALTIME_INBOX.md`, `docs/CALLIVIO_INBOX_ANALYTICS.md`, `docs/CALLIVIO_INBOX_SECURITY.md`, `docs/CALLIVIO_INBOX_TESTING.md`.

## 25. Voice Intelligence decisions introduced in Prompt 20

| # | Decision | Status | Notes |
|---|---|---|---|
| VI-01 | Five new tables: call_evaluations, call_evaluation_dimensions, sentiment_intent_analyses, knowledge_gaps, improvement_recommendations. | Implemented | Migration 0223, tenant RLS |
| VI-02 | Evidence-bound evaluation: scores are only assigned when evidence exists; missing evidence is marked unavailable, not as failure. | Implemented | No numeric quality score beyond dimension scores |
| VI-03 | Evaluation versioning: unique (call_id, evaluation_version); re-running same version updates; new version creates new record. | Implemented | Version: voice-intelligence-v1 |
| VI-04 | Human review preserves automated results separately; reviewer identity and timestamp recorded. | Implemented | Source tracked: ai vs human |
| VI-05 | Knowledge gaps deduplicated by (business_id, call_id, topic). | Implemented | Occurrence count incremented |
| VI-06 | Improvement recommendations are evidence-based, not prescriptive. | Implemented | Staff can dismiss or address |
| VI-07 | Async processing via call.analyze job; does not block call completion. | Implemented | BullMQ default queue |
| VI-08 | No voice recording consent field exists (consent implied by calling). | Confirmed | Documented |
| VI-09 | Sentiment/intent analysis table exists but analysis pipeline is not yet wired. | Deferred | Table ready, AI inference pending |
| VI-10 | No cross-tenant comparison or industry benchmarks. | Confirmed | Not implemented |

Prompt 20 documentation: `docs/CALLIVIO_VOICE_INTELLIGENCE.md`, `docs/CALLIVIO_CALL_OUTCOME_CLASSIFICATION.md`, `docs/CALLIVIO_CALL_QUALITY_RUBRIC.md`, `docs/CALLIVIO_AI_CALL_EVALUATION.md`, `docs/CALLIVIO_CALL_SUMMARIZATION.md`, `docs/CALLIVIO_SENTIMENT_INTENT_ANALYSIS.md`, `docs/CALLIVIO_KNOWLEDGE_GAP_DETECTION.md`, `docs/CALLIVIO_HUMAN_QUALITY_REVIEW.md`, `docs/CALLIVIO_VOICE_IMPROVEMENT_RECOMMENDATIONS.md`, `docs/CALLIVIO_VOICE_INTELLIGENCE_SECURITY.md`, `docs/CALLIVIO_VOICE_INTELLIGENCE_TESTING.md`.

## 26. Missed Call Recovery decisions introduced in Prompt 21

| # | Decision | Status | Notes |
|---|---|---|---|
| CR-01 | Detection reads provider status and disposition; no arbitrary duration threshold defines a missed call. | Implemented | `classifyMissedCall` |
| CR-02 | One opportunity per call via unique (business_id, call_id). | Implemented | Duplicate webhooks update classification |
| CR-03 | Automation is disabled by default; eligible calls become needs_review. | Implemented | Owner must enable rules |
| CR-04 | Outbound AI calling is not implemented; telephony adapters have no dial operation. | Confirmed | Staff callback tasks instead |
| CR-05 | SMS requires explicit consent and a phone number; missing consent records unreachable, not a send. | Implemented | Uses existing sms.send job |
| CR-06 | Email templates and rules exist; verified sender is not wired. | Partial | Not shown as automatic channel |
| CR-07 | WhatsApp is not implemented and not displayed. | Confirmed | No adapter |
| CR-08 | Scheduled, attempted, reached and recovered remain separate states. | Implemented | Analytics keep them distinct |
| CR-09 | Retry hours are computed in UTC; per-business timezone conversion is pending. | Deferred | Documented gap |
| CR-10 | No recovery revenue or invented pricing. | Confirmed | No confirmed revenue link |

Prompt 21 documentation: `docs/CALLIVIO_MISSED_CALL_RECOVERY.md`, `docs/CALLIVIO_MISSED_CALL_DETECTION.md`, `docs/CALLIVIO_RECOVERY_OPPORTUNITIES.md`, `docs/CALLIVIO_CALLBACK_SCHEDULING.md`, `docs/CALLIVIO_OUTBOUND_AI_CALLING.md`, `docs/CALLIVIO_RECOVERY_SMS.md`, `docs/CALLIVIO_RECOVERY_EMAIL.md`, `docs/CALLIVIO_RECOVERY_WHATSAPP.md`, `docs/CALLIVIO_RECOVERY_TEMPLATES.md`, `docs/CALLIVIO_RECOVERY_ANALYTICS.md`, `docs/CALLIVIO_RECOVERY_SECURITY.md`, `docs/CALLIVIO_RECOVERY_TESTING.md`.

## 27. Customer Feedback decisions introduced in Prompt 22

| # | Decision | Status | Notes |
|---|---|---|---|
| FB-01 | Customer feedback is separate from the existing product `feedback_submissions` table. | Implemented | New tables 0225 |
| FB-02 | Requests use hashed, expiring, single-use tokens. | Implemented | SHA-256, 14-day expiry |
| FB-03 | Public reviews are a separate data category; no provider integration exists. | Confirmed | No simulated Google reviews |
| FB-04 | Review gating is not used; the official review link is never conditioned on rating. | Confirmed | No automatic insertion |
| FB-05 | Templates default to disabled; nothing is sent automatically. | Implemented | Explicit send endpoint |
| FB-06 | Rating-derived sentiment is a transparent rule, labeled AI with confidence. | Implemented | Human correction sets source to human |
| FB-07 | Ratings 1-2 create internal service recovery cases, never automatic contact. | Implemented | No discounts or refunds |
| FB-08 | WhatsApp feedback is not implemented and not displayed. | Confirmed | No adapter |
| FB-09 | Email requests use existing email.send; verified address required. | Partial | No separate verified-sender check yet |
| FB-10 | No feedback revenue or invented benchmark. | Confirmed | Metrics from submissions only |

Prompt 22 documentation: `docs/CALLIVIO_CUSTOMER_FEEDBACK.md`, `docs/CALLIVIO_FEEDBACK_COLLECTION.md`, `docs/CALLIVIO_FEEDBACK_FORMS.md`, `docs/CALLIVIO_FEEDBACK_CLASSIFICATION.md`, `docs/CALLIVIO_SERVICE_RECOVERY.md`, `docs/CALLIVIO_PUBLIC_REVIEW_MANAGEMENT.md`, `docs/CALLIVIO_REVIEW_REQUEST_LINKS.md`, `docs/CALLIVIO_FEEDBACK_AUTOMATION.md`, `docs/CALLIVIO_SATISFACTION_ANALYTICS.md`, `docs/CALLIVIO_FEEDBACK_SECURITY.md`, `docs/CALLIVIO_FEEDBACK_TESTING.md`.

## 28. Online Booking Portal decisions introduced in Prompt 23

| # | Decision | Status | Notes |
|---|---|---|---|
| BP-01 | Public booking reuses services, availability, bookAppointment and existing appointment records. | Implemented | No second appointment system |
| BP-02 | Migration 0226 adds only booking page config, hashed customer tokens and backend events. | Implemented | RLS on all tables |
| BP-03 | Public booking disabled by default; owner publish permission required to enable. | Implemented | Safe default |
| BP-04 | Confirmation and management tokens are random and stored only as hashes. | Implemented | 30-day expiry |
| BP-05 | Displayed slots are not reservations; bookAppointment revalidates and locks staff. | Implemented | Existing engine |
| BP-06 | Booking source is recorded as public_booking_page. | Implemented | Shared analytics |
| BP-07 | Dedicated booking embed is not implemented. | Confirmed | Widget serves chat only |
| BP-08 | No visitor counts or conversion rate without compliant tracking. | Confirmed | Backend events only |
| BP-09 | Calendar sync remains provider-specific through existing jobs. | Confirmed | No new adapter |

## 29. Customer Payments decisions introduced in Prompt 24

| # | Decision | Status | Notes |
|---|---|---|---|
| CP-01 | Four new tables: customer_payments, payment_refunds, payment_webhook_events, service_payment_requirements. | Implemented | Migration 0227, tenant RLS |
| CP-02 | All monetary amounts in integer minor units. No floating-point arithmetic. | Implemented | cents for USD |
| CP-03 | Payment status and appointment status are separate. | Implemented | 13 payment statuses |
| CP-04 | No payment provider exists for business customer payments. | Confirmed | Stripe Connect is for SaaS/partner billing only |
| CP-05 | No customer-facing checkout flow. Domain layer ready for provider integration. | Deferred | Requires Stripe Payment Intents/Checkout |
| CP-06 | No receipts or invoices. Schema has receipt_url field for future use. | Deferred | Requires storage purpose "receipt" |
| CP-07 | No refund execution against provider. Refund records created but not sent. | Deferred | Requires provider refund API |
| CP-08 | No webhook handling for customer payment events. | Deferred | Requires provider webhook endpoint |
| CP-09 | Service payment requirements configurable per service (deposit, full, balance, optional). | Implemented | /settings/payments |
| CP-10 | SaaS billing and customer payments are completely separate. | Confirmed | Separate tables, permissions, reporting |

Prompt 24 documentation: `docs/CALLIVIO_CUSTOMER_PAYMENT_ARCHITECTURE.md`, `docs/CALLIVIO_PAYMENT_PROVIDER_CAPABILITIES.md`, `docs/CALLIVIO_BUSINESS_PAYMENT_SETTINGS.md`, `docs/CALLIVIO_APPOINTMENT_DEPOSITS.md`, `docs/CALLIVIO_PUBLIC_CHECKOUT.md`, `docs/CALLIVIO_CUSTOMER_PAYMENT_LIFECYCLE.md`, `docs/CALLIVIO_PAYMENT_RECONCILIATION.md`, `docs/CALLIVIO_REFUND_MANAGEMENT.md`, `docs/CALLIVIO_CUSTOMER_RECEIPTS.md`, `docs/CALLIVIO_PAYMENT_ANALYTICS.md`, `docs/CALLIVIO_SAAS_PAYMENT_SEPARATION.md`, `docs/CALLIVIO_CUSTOMER_PAYMENT_SECURITY.md`, `docs/CALLIVIO_CUSTOMER_PAYMENT_TESTING.md`.
