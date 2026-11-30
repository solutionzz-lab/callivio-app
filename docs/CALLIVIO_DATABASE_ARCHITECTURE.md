# CALLIVIO AI — Database Architecture & Tenant Ownership

> Product: **CALLIVIO AI** — direct-subscription SaaS by **100Solutionz Lab**. There is no partner, white-label, reseller or self-hosted offering in the product target. Partner/affiliate tables and routes exist in the tree (`packages/db/src/schema/index.ts:148-175`, `:282-351`, `:1940-2071`) and are **preserved but out of scope**; they are not proposed controls for this product.
>
> Status: **descriptive architecture document.** No schema changes, DDL, migrations, source edits or configuration changes are made here. Every new table or mechanism labelled **PROPOSED / FUTURE** is a design note only.
>
> Method: `docs/CALLIVIO_REPOSITORY_AUDIT.md` was read in full first. Each DB claim below was then checked against `packages/db/src/schema/index.ts`, `packages/db/migrations/0000_roles.sql`, `0002_rls.sql`, `0003_resolvers.sql`, `packages/db/src/client.ts`, `src/rls/context.ts`, `src/outbox.ts` and `src/cli.ts`, plus `apps/admin/src/lib/operator-request.ts`, `apps/admin/src/lib/startup-role-assertion.ts`, `apps/admin/app/api/webhooks/polar/route.ts` and worker scheduler/dispatcher files. **Source wins where it differs from the audit**; differences are recorded in §2.

---

## 1. Storage and access model at a glance

```mermaid
flowchart TD
  Req["HTTP request / worker job"] --> Wrapper["operatorRoute or partnerRoute or handleApiRequest or widget session resolver"]
  Wrapper --> Ctx["withBusinessTransaction: set_config app.user_id / business_id / actor_type / platform_key_id, true"]
  Ctx --> PG[("PostgreSQL 16 + pgvector: FORCE ROW LEVEL SECURITY")]
  PG --> Pol["Tenant policy: business_id = app.current_business_id() AND (allowed actor OR active membership)"]
  Pol --> Def["SECURITY DEFINER resolvers: app.resolve_business_by_* / app.can_access_business"]
  Def --> Rows["Tenant rows"]
  Def --> FKs["Composite (business_id, agent_id) FKs: second independent tenant boundary"]
  Wrapper --> Out["Outbox row in same tx: dedupeKey + SKIP LOCKED + DLQ"]
```

Evidence: request wrappers `apps/admin/src/lib/operator-request.ts:91-115`, `:128-135`; v1 pipeline `apps/admin/src/lib/public-api/http.ts:31-39`, `:154-268`; RLS context `packages/db/src/client.ts:92-110` and `packages/db/src/rls/context.ts:3-16`; policies `packages/db/migrations/0002_rls.sql:79-159`; resolvers `packages/db/migrations/0003_resolvers.sql:1-87`; outbox `packages/db/src/outbox.ts:27-62`, `:66-137`.

Two facts frame everything below:

1. **Tenant isolation is enforced twice.** RLS restricts rows by `business_id` plus membership/actor type (`0002_rls.sql:127-157`); deferred composite FKs stop a row from naming another business's agent even if RLS were bypassed (`packages/db/src/schema/index.ts:693`, `:886`, `:957`, `:1060`, `:1191`, `:1228`, `:1246`, `:1353`, `:716`; verified in `packages/db/src/cli.ts:274-309`).
2. **The database has no "current business" of its own.** It trusts the transaction-local GUCs set by `withBusinessTransaction` (`packages/db/src/client.ts:107-110`). Application code is responsible for resolving the correct business *before* opening that transaction.

---

## 2. Verification of the repository audit (and corrections)

| Audit claim | Verification result |
|---|---|
| Single Drizzle schema module exported at `schema/index.ts:2591`; `allTenantTables` at `:2527-2589`; `vector(1536)` at `:32-43` | **Confirmed** (`packages/db/src/schema/index.ts:32-43`, `:2527-2591`). |
| `withBusinessTransaction` sets four `app.*` settings with `true` (transaction-local) | **Confirmed** (`client.ts:92-110`; `rls/context.ts:13-16`). |
| `app.current_actor_type()` binds actor strings to `current_user` | **Confirmed** (`0002_rls.sql:25-39`): an `Callivio_app` session can only be `operator`/`system`; worker and dispatcher strings collapse to `none` unless the matching role is active. |
| Production role assertion rejects superuser/`rolbypassrls`/`rolcreaterole`/`rolcreatedb` | **Confirmed** (`client.ts:140-154`; `apps/admin/src/lib/startup-role-assertion.ts:19-53`). Note the assertion is *skipped* for `NODE_ENV !== "production"`, for the migrator role, and outside the admin startup path. |
| Superuser fallback risk when a role password/URL is absent | **Confirmed** (`client.ts:54-65`): `roleDatabaseUrl` returns the base `DATABASE_URL` unchanged when no `<ROLE>_PASSWORD` is found. This is a real risk for short-lived scripts and CI jobs that do not call `assertDatabaseRole`. |
| Outbox writes share the tenant transaction, `dedupeKey`, `SKIP LOCKED`, 10-attempt cap and DLQ | **Confirmed** (`outbox.ts:10-14`, `:27-47`, `:66-105`, `:118-137`; prune `:148-162`). |
| Cross-tenant probes behind `VERIFY_RLS_BEHAVIOR` | **Confirmed** (`packages/db/src/cli.ts:868-990`). |
| "Composite FKs from phoneNumbers/calls/conversations/agentRules/widgetKeys to `(agents.businessId, agents.id)`" | **Confirmed but incomplete.** The source also has composite FKs on `onboarding_number_claim_events` (`:716`), `knowledge_documents` (`:1191`), `knowledge_snippets` (`:1228`), `agent_knowledge_exclusions` (`:1246`) and `instagram_accounts` (named in `cli.ts:281`). Correction: `schema/index.ts:795` cited by the audit is the *referenced unique key* `agents_business_id_id_unique`, not a foreign key. |
| "Carrier webhook tenant lookups call `db.execute(sql…)` outside `withBusinessTransaction`" | **Confirmed for Polar** (`apps/admin/app/api/webhooks/polar/route.ts:110-112` uses `withDispatcherTransaction`, not an unbounded `db.execute`; the subsequent business-scoped write is inside `withBusinessTransaction` at `:128`). The audit's general caution is right, but the Polar path is a narrower, read-only dispatcher lookup followed by a scoped write. |

No other DB contradiction was found. The audit's claim that `users` is part of the tenant table array is *not* made; `users` has its own RLS policy (`0002_rls.sql:109-116`) and is absent from `allTenantTables` (`schema/index.ts:2527-2589`), which is correct.

---

## 3. Tenant ownership map

Legend for the **Access / RLS** column: `tenant` = `0002_rls.sql:149-153` default policy (`business_id = current_business_id()` **and** an allowed actor/membership); `special` = one of the hand-written policies in `0002_rls.sql:134-148`, `:161-165`; `auth` = `:98-107`; `self` = `:109-116`. All tenant tables are `ENABLE` + `FORCE` RLS (`:131-132`).

### 3.1 Identity and business root

| Entity | Primary key | Business ownership | Relationships / composite FKs | Required indexes | Unique constraints | Retention | Access / RLS | Evidence |
|---|---|---|---|---|---|---|---|---|
| `users` | `id uuid` default random (`:54`) | No `businessId`; `activeBusinessId` (`:65`) is a pointer only | `accounts`, `sessions`, `passkeys`, `businessMemberships`, `apiKeys.createdByUserId`; `platformRole` (`:64`) | `users_phone_idx` (`:75`) | `users_normalized_email_unique` (`:73`), `users_legacy_convex_id_unique` (`:74`) | No TTL; row deleted by cascade paths | `self`: `id = app.current_user_id()`; app role may read only `(id, platform_role, active_business_id)` and update `active_business_id` (`:109-116`, `:167-168`) | `schema/index.ts:51-77`, `0002_rls.sql:109-116` |
| `businesses` | `id uuid` (`:180`) | **The tenant root itself**; `id` is the value of `app.business_id` | `partnerId` (`:225`, out of product scope); child rows cascade from it | `businesses_partner_idx` partial (`:234`) | `businesses_slug_unique` (`:232`), `businesses_legacy_convex_id_unique` (`:233`) | No TTL; deleting a business cascades its tenant children | `special`: `can_access_business(id)` OR system/worker with matching context (`:134-138`); dispatcher read-only (`:161-165`) | `schema/index.ts:177-236`, `0002_rls.sql:134-138`, `:161-165` |
| `businessMemberships` | `id uuid` (`:241`) | `business_id NOT NULL → businesses.id` cascade (`:242`) | `userId → users.id` cascade (`:243`); role/status (`:244-245`) | `business_memberships_user_idx` (`:251`) | `business_memberships_business_user_unique (business_id, user_id)` (`:250`) | No TTL | `special`: system with context, or worker/dispatcher with context, or active membership (`:139-143`) | `schema/index.ts:238-253`, `0002_rls.sql:139-143` |
| `agents` | `id uuid` (`:755`) | `businessId NOT NULL → businesses.id` cascade (`:756`) | `defaultAgentOf`, `defaultAgentIdOf`, `agentOfRow`, `agentOrDefaultOf` helpers (`:799-824`); referenced by composite FKs below | — | `agents_one_default_per_business` partial (`:791`), `agents_business_id_id_unique (business_id, id)` (`:795`) | `archivedAt` (`:763`) soft-archive; no hard TTL | `tenant` | `schema/index.ts:752-797`, `cli.ts:274-309` |

### 3.2 Channels and history

| Entity | Primary key | Business ownership | Relationships / composite FKs | Required indexes | Unique constraints | Retention | Access / RLS | Evidence |
|---|---|---|---|---|---|---|---|---|
| `phoneNumbers` | `id uuid` (`:659`) | `businessId NOT NULL → businesses.id` cascade (`:660`) | **`phone_numbers_agent_fk (business_id, agent_id) → (agents.business_id, agents.id)`** (`:683`, `:693`) | `phone_numbers_business_idx` (`:697`) | `phone_numbers_e164_unreclaimed_unique` partial `status <> 'reclaimed'` (`:694`); `phone_numbers_provider_id_unique` (`:695`); `phone_numbers_carrier_connection_unique` partial (`:696`) | Status lifecycle `active → releasing → reclaimed` (`:667-669`); retained as history after reclaim | `tenant` | `schema/index.ts:656-699`, `0003_resolvers.sql:1-9` |
| `widgetKeys` | `id uuid` (`:871`) | `businessId NOT NULL` cascade (`:872`) | **`widget_keys_agent_fk (business_id, agent_id)`** (`:882`, `:886`); `allowedOrigins` (`:878`) | `widget_keys_business_created_idx` (`:888`) | `widget_keys_key_hash_unique` (`:887`) | No TTL; `status` can disable (`:877`) | `tenant`; public access only through signed session + origin checks, never direct table access | `schema/index.ts:868-890`, `apps/admin/src/lib/widget-access.ts:51-85` |
| `widgetVisitors` | `id uuid` supplied by client (`:895`) | `businessId NOT NULL` cascade (`:896`) | `contactId → contacts.id` set null (`:897`) + `contactLinkedAt` (`:900`) | `widget_visitors_business_last_seen_idx` (`:909`), `widget_visitors_contact_idx` (`:910`) | none beyond PK | `firstSeenAt`/`lastSeenAt` (`:904-905`); no TTL column | `tenant` | `schema/index.ts:892-912` |
| `conversations` | `id uuid` (`:934`) | `businessId NOT NULL` cascade (`:935`) | `contactId` (`:936`), `widgetVisitorId` (`:937`), **`conversations_agent_fk (business_id, agent_id)`** (`:953`, `:957`); `channel` (`:938`), `revision` (`:950`) | `conversations_business_status_idx`, `conversations_contact_idx`, `conversations_business_widget_visitor_idx` (`:957`) | none | `automationState`/paused fields (`:940-946`); no row TTL | `tenant` | `schema/index.ts:931-958` |
| `conversationSessions` | `id uuid` (`:963`) | `businessId NOT NULL` cascade (`:964`) | `conversationId NOT NULL` cascade (`:965`); `callId` (`:966`) | `conversation_sessions_conversation_idx` (`:978`) | `conversation_sessions_call_unique` partial (`:978`) | `closedAt`, `summaryGeneratedAt` (`:971-972`) | `tenant` | `schema/index.ts:960-979` |
| `messages` | `id uuid` (`:984`) | `businessId NOT NULL` cascade (`:985`) | `conversationId NOT NULL` cascade (`:986`), `conversationSessionId` set null (`:987`), `providerMessageId` (`:990`) | `messages_business_idx (business_id, created_at)`, `messages_conversation_idx`, `messages_sent_by_user_idx` (`:1014-1016`) | `messages_provider_id_unique` (`:1013`) | **`contentExpiresAt`** (`:1008`); hourly privacy sweep `privacy.scrubMessage` (`apps/worker/src/scheduler.ts:10`) redacts/removes expired content | `tenant` | `schema/index.ts:981-1018`, `apps/worker/src/scheduler.ts:10` |
| `calls` | `id uuid` (`:1023`) | `businessId NOT NULL` cascade (`:1024`) | `conversationId` (`:1025`), `contactId` (`:1026`), `provider`/`providerCallId` (`:1027-1028`), **`calls_agent_fk (business_id, agent_id)`** (`:1055`, `:1060`) | `calls_business_started_idx`, `calls_business_recording_idx` partial, `calls_open_live_started_idx` partial (`:1063-1065`) | `calls_provider_call_unique (provider, provider_call_id)` (`:1061`), `calls_gateway_session_unique` (`:1062`) | `startedAt`/`endedAt` (`:1043-1045`); recordings follow the plan retention switch (`apps/worker/src/handlers.ts:762`, `:1190`) | `tenant` | `schema/index.ts:1020-1067`, `0003_resolvers.sql:11-42` |
| `transcripts` | `id uuid` (`:1096`) | `businessId NOT NULL` cascade (`:1097`) | `callId NOT NULL → calls.id` cascade (`:1098`); `(call_id, sequence)` (`:1099`) | `transcripts_business_expires_idx` partial (`:1110`) | `transcripts_call_sequence_unique (call_id, sequence)` (`:1109`) | **`expiresAt`** (`:1105`) driven by the privacy retention sweep | `tenant` | `schema/index.ts:1093-1112`, `apps/worker/src/scheduler.ts:10` |
| `inboxItems` | `id uuid` (`:1072`) | `businessId NOT NULL` cascade (`:1073`) | `relatedCallId → calls.id` set null (`:1077`) | three `business_*` indexes (`:1087-1089`) | `inbox_items_legacy_convex_id_unique` (`:1086`) | `contentRetentionStatus`, `contentExpiresAt` (`:1079-1080`) | `tenant` | `schema/index.ts:1069-1091` |
| `contacts` | `id uuid` (`:829`) | `businessId NOT NULL` cascade (`:830`) | `contactPasscodes`, `conversations`, `calls`, `appointments`, `widgetVisitors.contactId` | `contacts_business_email_idx` (`:849`) | `contacts_business_phone_unique` partial (`:849`), `contacts_business_instagram_unique` partial (`:849`) | No TTL; `operatorBlockedAt` (`:843`) | `tenant` | `schema/index.ts:826-850`, `:853-866` |

### 3.3 Booking, knowledge, configuration

| Entity | Primary key | Business ownership | Relationships / composite FKs | Required indexes | Unique constraints | Retention | Access / RLS | Evidence |
|---|---|---|---|---|---|---|---|---|
| `appointments` | `id uuid` (`:1117`) | `businessId NOT NULL` cascade (`:1118`) | `contactId NOT NULL` (`:1119`), `staffId NOT NULL` (`:1120`), `serviceId NOT NULL` (`:1121`); GiST no-overlap exclusion added by migration `0005_booking_concurrency.sql` | `appointments_business_start_idx`, `appointments_staff_start_idx`, `appointments_business_created_idx` (`:1138-1140`) | `appointments_calendar_external_unique (business_id, calendar_external_id)` (`:1141`) | No TTL; `status` confirmed/cancelled (`:1125`) | `tenant`; booking rules in `packages/domain/src/server/booking.ts` | `schema/index.ts:1114-1143`, `0005_booking_concurrency.sql` |
| `knowledgeDocuments` | `id uuid` (`:1168`) | `businessId NOT NULL` cascade (`:1169`) | **`knowledge_documents_agent_fk`** (`:1183`, `:1191`); self-reference `websiteDocumentId` (`:1185`) | agent/status/hash indexes + GIN `to_tsvector` (`:1191`) | `knowledge_documents_business_url_unique` (`:1191`) | `active` and `sourceActive` switches (`:1172`, `:1187`); no hard TTL | `tenant` | `schema/index.ts:1165-1192` |
| `knowledgeChunks` | `id uuid` (`:1197`) | `businessId NOT NULL` cascade (`:1198`) | `documentId NOT NULL` cascade (`:1199`); `embedding vector(1536)` (`:1203`) | embedding-fingerprint, reembed-pending partial, GIN keyword (`:1210`) | `knowledge_chunks_document_sequence_unique` (`:1210`) | Re-embedded by fingerprint; no row TTL | `tenant` | `schema/index.ts:1194-1211`, `packages/db/src/cli.ts:180-184` |
| `knowledgeSnippets` | `id uuid` (`:1216`) | `businessId NOT NULL` cascade (`:1217`) | **`knowledge_snippets_agent_fk`** (`:1224`, `:1228`) | `business_agent`, `business_active` (`:1228`) | none | `active` flag (`:1222`) | `tenant` | `schema/index.ts:1213-1229` |
| `agentKnowledgeExclusions` | `id uuid` (`:1237`) | `businessId NOT NULL` cascade (`:1238`) | **`agent_knowledge_exclusions_agent_fk`** (`:1239`, `:1246`), document/snippet FKs (`:1240-1241`) | `business_agent` (`:1249`) | document+scope and snippet partial uniques (`:1247-1248`) | Deleted with document/snippet | `tenant` | `schema/index.ts:1234-1251` |
| `agentRules` | `id uuid` (`:1339`) | `businessId NOT NULL` cascade (`:1340`) | **`agent_rules_agent_fk (business_id, agent_id)`** (`:1346`, `:1353`); `channel` enum (`:1349`) | `agent_rules_business_order_idx` (`:1353`) | none | `active` (`:1343`) | `tenant` | `schema/index.ts:1336-1354` |
| `websiteIngestionJobs` | `id uuid` (`:1359`) | `businessId NOT NULL` cascade (`:1360`) | `rootDocumentId → knowledgeDocuments.id` (`:1361`) | (see source) | — | Job status history (`:1364`) | `tenant` | `schema/index.ts:1356-1375` |

### 3.4 Billing, operations, credentials

| Entity | Primary key | Business ownership | Relationships / composite FKs | Required indexes | Unique constraints | Retention | Access / RLS | Evidence |
|---|---|---|---|---|---|---|---|---|
| `billingAccounts` | `id uuid` (`:1546`) | `businessId NOT NULL` cascade (`:1547`) | One account per business; Polar/Stripe identifiers (`:1548-1595`) | `billing_accounts_customer_idx` (`:1599`) | `billing_accounts_business_unique`, `billing_accounts_billing_key_unique`, legacy unique (`:1599`) | No TTL | `tenant` (only worker/system write provider fields, per column comments) | `schema/index.ts:1543-1600` |
| `billingUsageEvents` | `id uuid` (`:1846`) | `businessId NOT NULL` cascade (`:1847`) | `periodKey`, `sourceKey`, `usageKind` (`:1848-1850`) | `billing_usage_status_idx` (`:1875`) | `billing_usage_source_unique (business_id, source_key)` (`:1875`) | Kept for reconciliation; no TTL column | `tenant` | `schema/index.ts:1843-1876` |
| `billingTransactions` / `billingUsageMonths` | `id uuid` (`:1823`, `:1881`) | `businessId NOT NULL` cascade (`:1824`, `:1882`) | Provider source ids / period rollups | `business_occurred` / `business_period` (`:1840`, `:1899`) | `billing_transactions_kind_source_unique` (`:1840`), `billing_usage_months_business_period_unique` (`:1899`) | No TTL | `tenant` | `schema/index.ts:1820-1841`, `:1878-1900` |
| `providerEvents` | `id uuid` (`:2107`) | `businessId` nullable set null (`:2111`) (or partner id, out of scope) | `provider`, `providerEventId` (`:2108-2109`) | `provider_events_business_idx` (`:2120`) | **`provider_events_provider_id_unique (provider, provider_event_id)`** (`:2119`) | No TTL; `status` (`:2115`) | `special`: system/dispatcher OR business with membership (`:144-148`) | `schema/index.ts:2104-2123`, `apps/admin/app/api/webhooks/polar/route.ts:121-129` |
| `outboxMessages` | `id uuid` (`:2128`) | `businessId` nullable set null (`:2131`) | `topic`, `aggregateType`, `aggregateId` (`:2129-2133`) | `outbox_available_idx`, `outbox_dead_letter_idx`, `outbox_business_idx` (`:2148-2150`) | **`outbox_dedupe_key_unique`** (`:2147`) | **Pruned** after publication by `prunePublishedOutbox` (`outbox.ts:148-162`, called from `apps/worker/src/outboxDispatcher.ts:80`); once-per-business topics preserved (`outbox.ts:139-140`) | `special`: system/dispatcher OR business with membership (`:144-148`) | `schema/index.ts:2125-2152`, `packages/db/src/outbox.ts:27-162` |
| `auditLogs` | `id uuid` (`:2075`) | `businessId NOT NULL` cascade (`:2076`) | `actorUserId` set null (`:2077`), `entityType`/`entityId` (`:2079-2080`) | `audit_logs_business_created_idx`, `audit_logs_entity_idx` (`:2085`) | legacy id unique (`:2085`) | No TTL | `tenant` | `schema/index.ts:2072-2086` |
| `idempotencyKeys` | `id uuid` (`:2091`) | `businessId` nullable set null (`:2094`) | `scope`, `key`, stored response (`:2092-2098`) | `idempotency_business_idx` (`:2101`) | **`idempotency_scope_key_unique (scope, key)`** (`:2101`) | `api.retention` hourly job prunes expired records (`apps/worker/src/scheduler.ts:23`, `apps/worker/src/handlers.ts:1441`) | `tenant` | `schema/index.ts:2088-2102`, `apps/admin/src/lib/public-api/http.ts:248-268` |
| `apiKeys` | `id uuid` (`:2237`) | `businessId NOT NULL` cascade (`:2238`) | `keyHash` only; `createdByUserId`/`revokedByUserId` set null (`:2243-2244`) | `api_keys_business_created_idx` (`:2252`) | `api_keys_key_hash_unique`, `api_keys_prefix_unique` (`:2250-2251`) | `revokedAt` (`:2246`), no row TTL | `tenant` | `schema/index.ts:2234-2254` |
| `webhookEndpoints` | `id uuid` (`:2288`) | `businessId NOT NULL` cascade (`:2289`) | `encryptedSecret` (`:2293`); `createdByApiKeyId` (`:2297`) | `webhook_endpoints_business_status_idx` (`:2306`) | none | Disabled after repeated failures (`:2294-2303`); no row TTL | `tenant` | `schema/index.ts:2285-2307` |
| `webhookEvents` / `webhookDeliveries` / `webhookDeliveryAttempts` | `id uuid` each (`:2312`, `:2324`, `:2347`) | `businessId NOT NULL` cascade on all three (`:2313`, `:2325`, `:2348`) | delivery → endpoint + event cascade (`:2326-2327`), attempt → delivery cascade (`:2349`) | indexes `:2318`, `:2338-2340`, `:2358-2359` | `webhook_delivery_attempts_delivery_number_unique` (`:2358`) | Delivery attempt history; no TTL column | `tenant` | `schema/index.ts:2309-2361` |

**Audit/ops tables (`0002_rls.sql:96-107`):** `accounts`, `sessions`, `verifications` (and `users` via `:109-116`) are owned by `Callivio_auth` with full access; they are not tenant tables. `platformKeyBusinesses` (`schema/index.ts:2271-2283`) is a direct-SaaS operator concern, not a partner grant; it is tenant-listed (`:2584`).

---

## 4. The ownership chain, link by link

```mermaid
flowchart LR
  U[users] -->|businessMemberships.user_id| B[businesses]
  B -->|agents.business_id| A[agents]
  A -->|phoneNumbers (business_id, agent_id)| P[phoneNumbers]
  P -->|calls.business_id; provider routing| C[calls]
  C -->|calls.conversation_id / contact_id| V[conversations]
  V -->|contacts / widgetVisitors| CT[contacts]
  CT -->|appointments.contact_id| AP[appointments]
```

| Link | How it is enforced | Verdict |
|---|---|---|
| `User → Business` via `businessMemberships` | DB: `business_id`/`user_id` FKs (`schema/index.ts:242-243`) + unique pair (`:250`). Query-time: `app.has_business_membership()` (`0002_rls.sql:41-55`) and `app.can_access_business()` (`:57-66`). Application: `operatorRoute` resolves `businessId` from the signed-in session and checks brand + path capability inside a transaction (`apps/admin/src/lib/operator-request.ts:97-115`). | **Enforced by FK + RLS + application check.** |
| `Business → AI Agent` | DB: `agents.businessId NOT NULL` FK (`:756`); one default per business via partial unique (`:791`); unique `(business_id, id)` (`:795`) exists specifically for the composite FKs. Application: agent helpers scope every default-agent lookup by business (`:799-824`). | **Enforced by FK + unique key + application check.** |
| `AI Agent → Phone Number` | DB: `phoneNumbers.businessId` (`:660`) **and** deferred composite FK `(business_id, agent_id) → agents(business_id, id)` (`:683`, `:693`). Acceptance: trigger `phone_numbers_assign_agent` and `phone_numbers_guard_agent` checked by `cli.ts:304-305`. Application: claim writes set both columns server-side. | **Enforced by composite FK + trigger + application.** |
| `Phone Number → Calls` | DB: `calls.businessId` (`:1024`), `provider`/`providerCallId` unique (`:1061`), `calls_agent_fk` (`:1060`). Inbound resolution: `app.resolve_business_by_phone(text)` SECURITY DEFINER (`0003_resolvers.sql:1-9`) and `resolve_business_by_call*` (`:11-29`). Application: webhook verifies signature, resolves business, then writes inside `withBusinessTransaction` (`apps/admin/app/api/webhooks/polar/route.ts:110-129` is the billing analogue). | **Enforced by RLS + DEFINER resolver + provider signature + scoped write.** There is no FK from `calls` to `phoneNumbers` — the association is `businessId` plus provider identifiers, so a wrong-number mapping would be a correctness bug, not an FK violation. |
| `Calls → Conversations` | DB: `calls.conversationId` is a nullable FK (`:1025`); `conversationSessions.callId` has a partial unique (`:978`). Both tables carry `businessId` and both composite-FK to the same agent (`:957`, `:1060`). Application: `getOrCreateWidgetConversation` keys web chat on `widgetVisitorId` (`apps/admin/app/api/widget/chat/route.ts:87`) — web chat has no phone. | **Enforced by FK + RLS + composite FK; the business-scoped pairing is an application invariant.** |
| `Conversations → Contacts` | DB: `conversations.contactId` FK set null (`:936`); `widgetVisitorId` FK set null (`:937`); contact linked to visitor with `contactLinkedAt` (`:897-900`). Both rows carry the same `businessId`. | **Enforced by FK + RLS; cross-link correctness is application logic.** |
| `Contacts → Appointments` | DB: `appointments.contactId NOT NULL` FK (`:1119`) + `businessId` (`:1118`) + `staffId`/`serviceId` FKs (`:1120-1121`); no-overlap GiST exclusion in `0005_booking_concurrency.sql`. Booking domain checks availability inside the tenant transaction. | **Enforced by FKs + RLS + exclusion constraint + domain check.** |

**Summary:** RLS is the universal tenant boundary; composite FKs are an independent boundary only for agent-bearing tables. Links that rely solely on two columns both carrying the same `businessId` (calls ↔ conversations, conversations ↔ contacts, appointments ↔ contacts) are *not* protected by a composite FK across the pair. **PROPOSED / FUTURE:** composite FKs such as `(business_id, conversation_id)` on `messages` and `(business_id, contact_id)` on `appointments`, to be designed and reviewed with a migration in a later milestone — **not present today and not added by this document**.

---

## 5. RLS runtime model

### 5.1 Roles and context

- Roles (`packages/db/src/client.ts:14-21`): `Callivio_migrator`, `Callivio_auth`, `Callivio_app`, `Callivio_worker`, `Callivio_dispatcher`, `Callivio_readonly`, `Callivio_finance_export`. Tenant DDL grants CRUD to app + worker, `SELECT` to readonly (`:155-156`), dispatcher gets a business-listing policy only (`:161-165`), finance export gets billing transaction reads (`:260-267` in `cli.ts`).
- Context (`packages/db/src/rls/context.ts:3-16`): `ActorType = operator | worker | dispatcher | system`; `RlsContext` carries optional `userId`, `businessId`, `platformKeyId` plus required `actorType`. One statement sets all four GUCs with `set_config(..., true)` — transaction-local, so pooled connections cannot leak context to the next checkout.
- Entry points: `withBusinessTransaction(db, context, cb)` (`client.ts:92-131`) and `withDispatcherTransaction(db, cb)` (`:133-138`, hardcoded `actorType: "dispatcher"`). Every durable domain operation and outbox state change uses one of these.

### 5.2 SECURITY DEFINER resolvers

- `app.current_user_id()`, `app.current_business_id()`, `app.current_actor_type()` are `SECURITY INVOKER`, `STABLE`, with pinned `search_path = pg_catalog` (`0002_rls.sql:5-39`).
- `app.has_business_membership(uuid)` and `app.can_access_business(uuid)` are `SECURITY DEFINER` with pinned `search_path` (`:41-66`).
- Inbound provider resolvers `app.resolve_business_by_phone/call/call_id/gateway_session/message/slug/invitation` are `SECURITY DEFINER`, pinned `search_path`, and explicitly **REVOKE ALL FROM PUBLIC** then narrow `GRANT EXECUTE` to `Callivio_app` and `Callivio_worker` only (`0003_resolvers.sql:1-87`). This is how an unauthenticated carrier webhook maps a provider identifier to a tenant before any tenant write.
- Function privileges are asserted during migration verification (`packages/db/src/cli.ts:310-319`): no runtime role may execute the agent helper functions; agents may be created only by triggers.

### 5.3 Production role assertion

- `assertDatabaseRole` (`client.ts:140-154`) queries `pg_roles` and fails unless `current_user` equals the configured role **and** `rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb` is false. It short-circuits outside production and for the migrator (`:144`).
- Admin startup asserts all four runtime roles, after waiting for a fresh deploy to finish role creation; a role with too much privilege fails immediately rather than retrying (`apps/admin/src/lib/startup-role-assertion.ts:6-11`, `:19-53`).

### 5.4 Superuser fallback risk (residual)

`roleDatabaseUrl` (`client.ts:54-65`) prefers `<ROLE>_DATABASE_URL`, then derives a URL from `DATABASE_URL` when `<ROLE>_PASSWORD` exists; **if neither exists it silently returns the base `DATABASE_URL`**. On a fresh install that URL is the superuser, which bypasses RLS. Production admin/worker startup assertions catch this for those processes, but short-lived CLI/scripts and CI jobs using stale environment names are not necessarily asserted. **PROPOSED / FUTURE:** make the fallback an error outside explicitly privileged tooling, and have every production process call `assertDatabaseRole` before its first tenant query. This is a control proposal; no source change is made here.

### 5.5 Cross-tenant probe tooling

`packages/db/src/cli.ts:868-990` (`verifyRlsBehavior`, enabled by `VERIFY_RLS_BEHAVIOR=true`) creates throwaway businesses A/B/C and a user, then asserts, as `Callivio_app`:

1. the operator sees exactly its own business and zero foreign services (`:915-923`);
2. partner isolation and member-level brand/telemetry update denial (`:925-938`) — partner-specific, out of product scope but still verified by the tool;
3. switching `app.business_id` to business B yields zero rows (`:940-944`);
4. a partner business is invisible until an open exists (`:946-967`) — out of product scope;
5. claiming `worker`/`dispatcher` actor types from an app-role session yields zero rows (`:968-976`);
6. a real `Callivio_worker` session with `actor_type=worker` sees its business (`:978-983`).

`packages/db/src/cli.ts:274-319` separately asserts composite-FK existence/validation/deferral, triggers, guards, grants, and that runtime roles cannot execute agent helper functions. Migration file/registry parity is enforced at `:754-866`. **PROPOSED / FUTURE:** a direct-SaaS-only probe variant that skips partner fixtures while keeping checks 1, 3, 5 and 6.

---

## 6. Explicit requirements checklist

| # | Requirement | Status | Mechanism (EXISTING) or control (PROPOSED / FUTURE) |
|---|---|---|---|
| 1 | One phone number belongs to one business at a time | **EXISTING** | `phoneNumbers.businessId NOT NULL` FK (`schema/index.ts:660`); partial unique `phone_numbers_e164_unreclaimed_unique` on `e164` where `status <> 'reclaimed'` (`:694`) prevents two live rows for the same number; `provider_phone_id` unique (`:695`) and `(carrier, carrier_connection_id)` partial unique (`:696`) prevent duplicate carrier assignments. Claim flow reserves via `onboardingNumberClaimEvents` with `(business_id, idempotency_key)` unique (`:716`). |
| 2 | A number resolves to a business **and** an agent | **EXISTING (partial)** | Row carries both `businessId` (`:660`) and `agentId` (`:683`) joined by the deferred composite FK (`:693`); inbound business lookup via `app.resolve_business_by_phone` (`0003_resolvers.sql:1-9`). **PROPOSED / FUTURE:** one SECURITY DEFINER resolver returning `(business_id, agent_id)` atomically so webhook and widget code cannot resolve the two separately. |
| 3 | Never trust client `business_id` / `agent_id` | **EXISTING** | `operatorRoute` requires every named `businessId` (query, `x-business-id`, body) to be a UUID and the same one, then re-checks access inside `withBusinessTransaction` (`apps/admin/src/lib/operator-request.ts:82-89`, `:97-115`). v1 pipeline rejects a `Callivio-Business` header that differs from a per-business key's own business (`apps/admin/src/lib/public-api/http.ts:186-195`). **PROPOSED / FUTURE:** extend the same cross-check to `agentId` on every write route; today agent ownership is enforced in the DB by composite FKs rather than an explicit request-name check. |
| 4 | Server-side resolution of tenant and channel | **EXISTING** | DEFINER resolvers (`0003_resolvers.sql:1-87`), widget key hash → business/agent resolution inside a worker-context transaction (`apps/admin/src/lib/widget-access.ts:30-68`), and `withBusinessTransaction` at every domain entry point (`client.ts:92-131`). |
| 5 | Background jobs preserve tenant context | **EXISTING** | Outbox messages carry `businessId` (`schema/index.ts:2131`); claim, publish, fail and prune all run through `withDispatcherTransaction`/`withBusinessTransaction` (`outbox.ts:72-104`, `:112-115`, `:126-136`, `:152-161`); scheduler jobs are tenant-scoped (`apps/worker/src/scheduler.ts:10-23`). **PROPOSED / FUTURE:** assert at job dispatch that the envelope's `businessId` equals the transaction's `app.business_id` before any write, and add a startup assertion for every production process (see §5.4). |
| 6 | Provider events cannot double-process | **EXISTING** | `provider_events_provider_id_unique (provider, provider_event_id)` (`:2119`); Polar webhook uses `INSERT ... onConflictDoNothing()` and reports `duplicate` (`apps/admin/app/api/webhooks/polar/route.ts:121-129`); the reconciliation job is enqueued with a deterministic `dedupeKey` in the same transaction (`:124`; `outbox.ts:27-62`); `idempotencyKeys` scope+key unique (`:2101`). Widget/REST idempotency is described in the API blueprint. |

---

## 7. Retention summary

| Data | Mechanism | Evidence |
|---|---|---|
| Message and transcript content | `messages.contentExpiresAt`, `transcripts.expiresAt`, `inboxItems.contentExpiresAt`, `unansweredQuestions.contentExpiresAt`; hourly `privacy-retention-sweep` (`privacy.scrubMessage`) | `schema/index.ts:1008`, `:1105`, `:1080`, `:1326`; `apps/worker/src/scheduler.ts:10` |
| Call recordings | Retention switch in privacy job; OpenAI retains 30 days; copying disabled under ZDR | `apps/worker/src/handlers.ts:762`, `:1190` (see `docs/voice/runtime.md`) |
| Published outbox rows | Pruned in batches; unpublished, dead-lettered and once-per-business rows kept | `packages/db/src/outbox.ts:139-162`; `apps/worker/src/outboxDispatcher.ts:80` |
| Idempotency records / product events | Hourly `api.retention` job | `apps/worker/src/scheduler.ts:23`; `apps/worker/src/handlers.ts:1441` |
| Tenant rows generally | No TTL column; deletion of a business cascades to its tenant children via the FK graph, while some provider references use `ON DELETE SET NULL` | `schema/index.ts:242`, `:660`, `:830`, `:935`, `:985`, `:1024`, `:1118` etc. |

---

## 8. Boundaries of this document

- **No DDL, no migrations, no schema changes.** Every `PROPOSED / FUTURE` item is a design note for a later reviewed milestone.
- Partner/affiliate/white-label/platform-only tables and grants are documented only where they are part of verified enforcement tooling; they are excluded from the target product's proposed controls.
- Prices, plan terms and commercial entitlements are deliberately not restated or invented here; see `packages/shared/src/billing.ts` for the existing catalog if needed.
