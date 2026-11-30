# CALLIVIO AI — API Blueprint (existing contract + PROPOSED extensions)

> Product: **CALLIVIO AI** — direct-subscription SaaS by **100Solutionz Lab**. No partner, white-label, reseller or self-hosted offering in the product target. The registry contains partner operations (`packages/shared/src/publicApi/operations.ts:258-296`) and partner route handlers (`apps/admin/app/api/partner/**`, `apps/admin/app/api/v1/partner/**`); these are **EXISTING but out of scope** and are deliberately excluded from every PROPOSED list below.
>
> Status: descriptive + design document only. No source, config, schema or route files are changed. All new endpoints are explicitly marked **PROPOSED / FUTURE**. No prices or plan terms are invented.
>
> Method: the repository audit (`docs/CALLIVIO_REPOSITORY_AUDIT.md`) was read first, then API claims were checked against `apps/admin/app/api/**`, `apps/admin/src/lib/public-api/{http,rate-limit,routes}.ts`, `apps/admin/src/lib/operator-request.ts`, `apps/admin/src/lib/widget-{access,policy}.ts`, `apps/admin/app/embed.js/route.ts`, `packages/shared/src/publicApi/{operations,schemas}.ts`, and the DB files referenced throughout. Source wins on any mismatch; corrections are in §2.

---

## 1. The four existing API surfaces

| Surface | Authentication | Tenant authorization | Transport-level controls | Evidence |
|---|---|---|---|---|
| **Dashboard route handlers** (`/api/*`) | Better Auth session via `requireApiSession`; wrappers `signedInRoute` (any signed-in user) and `operatorRoute` (one business) | `operatorRoute` requires UUID-consistent `businessId` from query/header/body, then checks brand + path capability + membership inside `withBusinessTransaction`; role re-checked in `.transaction({ minimumRole })` | JSON body limit via `RouteOptions.maxBodyBytes`; no per-route HTTP idempotency (domain dedupe/outbox used instead) | `apps/admin/src/lib/operator-request.ts:44-47`, `:82-89`, `:91-135`; `apps/admin/src/lib/api-helpers.ts` (`requireApiSession`) |
| **v1 public REST API** (`/api/v1/*`) | `Authorization: Bearer <key>`: per-business key (`lsk_`) or platform key (`lsp_`, from `PLATFORM_API_KEYS` or partner console) | Scope from `apiOperations` + `Callivio-Business` header cross-check against a per-business key; platform keys must name a business and pass `requirePlatformBusinessAccess` | Redis fixed-window rate limit per key id; optional/required `Idempotency-Key` with stored response; `{ data }` responses | `apps/admin/src/lib/public-api/http.ts:31-39`, `:154-268`; `rate-limit.ts:16-63`; `packages/shared/src/publicApi/operations.ts:127-149` |
| **Website widget** (`/api/widget/*`, `/embed.js`, `/embed/[key]`) | Public widget key (`wk_live_…`) → short-lived signed session token; `x-widget-parent-origin` must match token origin | Widget key hash resolves business + agent in a worker-context transaction; `allowedOrigins` checked with `strictOrigin` | Strict Origin/CORS checks; per-IP, per-visitor, per-key fixed windows; loader lookup rate limit | `apps/admin/src/lib/widget-access.ts:30-85`; `apps/admin/src/lib/widget-policy.ts:3-68`; `apps/admin/app/api/widget/session/route.ts:14-53`; `apps/admin/app/embed.js/route.ts:11-38` |
| **Inbound provider webhooks** (`/api/webhooks/*`) | Provider signature (Twilio HMAC, Telnyx Ed25519, Polar Standard Webhooks, Stripe, OpenAI, Instagram, Cal.com/Calendly) | Provider id → business via `SECURITY DEFINER` resolvers; write inside `withBusinessTransaction` | Provider dedupe ids + `providerEvents` unique key + outbox `dedupeKey` | `apps/admin/app/api/webhooks/polar/route.ts:15-27`, `:61-133`; `packages/db/migrations/0003_resolvers.sql:1-87`; `packages/db/src/schema/index.ts:2104-2152` |

Better Auth itself enables rate limiting (60/min default, 30 max, custom rules for sign-in/sign-up/passkey) with a storage fallback to `"memory"` when no secondary storage is configured (`apps/admin/src/lib/auth.ts:506-519`) — consistent with the audit's warning that this is per-process without Redis.

---

## 2. Verification against the audit (corrections)

| Audit statement | Finding |
|---|---|
| "v1 public API: bearer key → scope → business → rate limit → idempotency" | **Confirmed** (`public-api/http.ts:161-268`). Correction: cross-business header rejection applies to per-business keys at `:189-191`; platform keys instead *must* supply the header (`:192-195`). |
| "Widget group A; `/embed.js` route with fallback stub (D only when asset missing)" | **Confirmed** (`apps/admin/app/embed.js/route.ts:11-20`, `:40-62`). |
| "Outbound webhook management B; domain transport tested" | **Confirmed** at the route level: `/api/webhook-endpoints/**` are `operatorRoute` handlers (`apps/admin/app/api/webhook-endpoints/route.ts:8`, `:11`). |
| "No separate `/calls` or `/messages` pages (unified inbox)" | **Confirmed as a UI statement, not an API statement.** HTTP APIs for both exist: `GET /api/calls` (`apps/admin/app/api/calls/route.ts:8`) and `GET/POST/PATCH /api/messages` (`apps/admin/app/api/messages/route.ts:21`, `:48`, `:54`). |
| "MCP/public API/CLI/Zapier" | **Confirmed**: `/api/mcp` exposes GET/POST/DELETE to a single handler (`apps/admin/app/api/mcp/route.ts:9-11`); v1 route handlers bind directly to registry handlers, e.g. `apps/admin/app/api/v1/widget-keys/route.ts:7-8`, and unsupported methods use `methodNotAllowed` (`:10-13`). |

---

## 3. Existing APIs by group

Shared notes for the tables: **Auth** `session` = Better Auth cookie via `operatorRoute`/`signedInRoute`; `bearer` = v1 key; `key` = widget key/session token; `sig` = provider signature. **Tenant authz** `business` = `operatorRoute` checks; `v1-business` = key scope + header check; `key-scope` = widget key → business/agent; `resolver` = DEFINER business resolution. **Idempotency** column describes HTTP-layer support only; domain dedupe is described in §7. **Rate limit** column describes HTTP-layer support; all dashboard routes still inherit proxy/session protections.

### 3.1 Auth

| Method | Route | Auth | Tenant authz | Idempotency | Rate limiting | Evidence |
|---|---|---|---|---|---|---|
| GET, POST | `/api/auth/[...all]` | Better Auth handler | none (auth surface) | none | Better Auth 60s windows; sign-in 5, sign-up 3 | `apps/admin/app/api/auth/[...all]/route.ts:9,13`; `auth.ts:506-519` |
| GET | `/api/auth/providers` | public | none | none | Better Auth defaults | `apps/admin/app/api/auth/providers/route.ts` |
| POST | `/api/auth/email-otp/send-verification-otp` | email OTP plugin | none | none | plugin + Better Auth rules | `apps/admin/app/api/auth/email-otp/send-verification-otp/route.ts:19`; `auth.ts:392-397` |
| GET | `/api/v1/me` | bearer (any valid key) | optional (`business: "optional"`) | none | per-key v1 limit | `operations.ts:162`; `apps/admin/app/api/v1/me/route.ts` |

### 3.2 Businesses

| Method | Route | Auth | Tenant authz | Idempotency | Rate limiting | Evidence |
|---|---|---|---|---|---|---|
| GET, POST, PATCH | `/api/businesses`, `/api/businesses/switch`, `/api/setup`, `/api/setup/forwarding` | session (`signedInRoute`/`operatorRoute`) | business / account-level | none | none beyond session | `apps/admin/app/api/businesses/route.ts`; `businesses/switch/route.ts`; `setup/route.ts:13,41`; `setup/forwarding/route.ts:11` |
| GET | `/api/v1/business` | bearer `business:read` | `v1-business` | none | per-key | `operations.ts:163`; `apps/admin/app/api/v1/business/route.ts` |
| PATCH | `/api/v1/business` | bearer `business:write` | `v1-business` | none | per-key | `operations.ts:164` |
| GET, PATCH, POST | `/api/onboarding/*` | session `operatorRoute` | business | none | none | `apps/admin/app/api/onboarding/stage/route.ts`; `onboarding/phone-verification/route.ts:13,22`; `onboarding/phone-numbers/search/route.ts:9` |
| GET, POST | `/api/v1/businesses` | bearer `businesses:create`/`business:read`, platform keys only | `business: "none"` | **required** for create (`Idempotency-Key`) | per-key | `operations.ts:165-166` |
| GET, POST | `/api/v1/onboarding`, `/api/v1/onboarding/complete` | bearer `business:read/write` | `v1-business` | none | per-key | `operations.ts:193-195` |

### 3.3 Agents ("receptionist" in v1)

| Method | Route | Auth | Tenant authz | Idempotency | Rate limiting | Evidence |
|---|---|---|---|---|---|---|
| GET, POST | `/api/agents`, `/api/agents/channels` (PUT) | session `operatorRoute` | business + role | none | none | `apps/admin/app/api/agents/route.ts:13,15`; `agents/channels/route.ts:13` |
| GET, PATCH, DELETE | `/api/agents/[agentId]`, `/api/agents/[agentId]/default` (POST) | session `operatorRoute` | business + role | none | none | `apps/admin/app/api/agents/[agentId]/route.ts:21,24,40`; `agents/[agentId]/default/route.ts:11` |
| GET, PATCH | `/api/agent`, `/api/agent/test-chat` (POST), `/api/agent/test-window` (GET) | session `operatorRoute` | business | none | none | `apps/admin/app/api/agent/route.ts:13,31`; `agent/test-chat/route.ts:24` |
| GET, POST, PATCH, DELETE | `/api/rules`, `/api/rules/[id]` | session `operatorRoute` | business | none | none | `apps/admin/app/api/rules/route.ts:22-43` |
| GET | `/api/v1/receptionist`, `/api/v1/agents`, `/api/v1/agents/{agent_id}` | bearer `business:read` | `v1-business` | none | per-key | `operations.ts:168-170` |
| PATCH | `/api/v1/receptionist` | bearer `business:write` | `v1-business` | none | per-key | `operations.ts:171` |
| GET, POST, PATCH, DELETE, reorder | `/api/v1/rules`, `/api/v1/rules/{rule_id}`, `/api/v1/rules/reorder` | bearer `business:read/write` | `v1-business` | `idempotent: true` on create | per-key | `operations.ts:172-176` |

### 3.4 Phone numbers

| Method | Route | Auth | Tenant authz | Idempotency | Rate limiting | Evidence |
|---|---|---|---|---|---|---|
| GET, DELETE | `/api/phone-numbers` | session `operatorRoute` | business | none | none | `apps/admin/app/api/phone-numbers/route.ts:12,33` |
| POST | `/api/phone-numbers/extra/search`, `…/extra/claim`, `…/replacement/search`, `…/replacement/claim` | session `operatorRoute` | business | domain claim keys | none | `apps/admin/app/api/phone-numbers/extra/search/route.ts:10`; `extra/claim/route.ts:10`; `replacement/search/route.ts:9` |
| GET | claim status routes | session `operatorRoute` | business | none | none | `apps/admin/app/api/phone-numbers/extra/claim/[claimId]/route.ts:7` |
| GET, POST | `/api/v1/phone-numbers`, `…/search`, `…/claims`, `…/{phone_number_id}/replace`, `…/extra/*` | bearer `phone_numbers:manage` | `v1-business` | **required** on claims/replace | per-key + operation-specific claim limits (3/hour, 2/day, 5/30 days in descriptions) | `operations.ts:185-192`; `apps/admin/app/api/v1/phone-numbers/claims/route.ts:7` |

### 3.5 Calls

| Method | Route | Auth | Tenant authz | Idempotency | Rate limiting | Evidence |
|---|---|---|---|---|---|---|
| GET | `/api/calls`, `/api/calls/active` | session `operatorRoute` | business | none | none | `apps/admin/app/api/calls/route.ts:8`; `calls/active/route.ts:11` |
| GET, PATCH | `/api/calls/[callId]` | session `operatorRoute` | business | none | none | `apps/admin/app/api/calls/[callId]/route.ts:10,17` |
| GET | `/api/calls/[callId]/recording`, `/recording/audio` | session `operatorRoute` | business + recording ownership | none | none | `apps/admin/app/api/calls/[callId]/recording/route.ts:9`; `recording/audio/route.ts:24` |
| GET | `/api/v1/calls`, `/api/v1/calls/{call_id}` | bearer `calls:read` | `v1-business` | none | per-key + pagination | `operations.ts:220-221`; `apps/admin/app/api/v1/calls/route.ts` |
| POST | `/api/voice/live/session`, `/api/voice/live/session/end` (OPTIONS + POST) | session/embedded token | business + allowance | none | none at HTTP layer | `apps/admin/app/api/voice/live/session/route.ts:59,70`; `session/end/route.ts:10,19` |
| POST | `/api/webhooks/openai/live`, `/api/webhooks/twilio/*`, `/api/webhooks/telnyx/*` | `sig` | `resolver` | provider event ids | none at HTTP layer | `apps/admin/app/api/webhooks/openai/live/route.ts:24`; `webhooks/twilio/voice/route.ts:26`; `webhooks/telnyx/voice/route.ts:23` |

### 3.6 Contacts and conversations

| Method | Route | Auth | Tenant authz | Idempotency | Rate limiting | Evidence |
|---|---|---|---|---|---|---|
| GET, POST, PATCH, DELETE | `/api/contacts`, `/api/contacts/[contactId]`, `/api/contacts/[contactId]/passcode` (PUT/DELETE) | session `operatorRoute` | business | none | none | `apps/admin/app/api/contacts/route.ts:10,21`; `contacts/[contactId]/route.ts:10,12,25`; `contacts/[contactId]/passcode/route.ts:12,20` |
| GET | `/api/inbox`, `/api/messages` | session `operatorRoute` | business | none | none | `apps/admin/app/api/inbox/route.ts:20`; `messages/route.ts:21` |
| POST, PATCH | `/api/messages` | session `operatorRoute` | business | none | none | `apps/admin/app/api/messages/route.ts:48,54` |
| GET, POST | `/api/v1/contacts`, `/api/v1/contacts/{contact_id}`, `/api/v1/contacts/passcodes[/generate]` | bearer `contacts:read/write` | `v1-business` | **not idempotent** for PIN routes (stored replay would expose a short PIN); `idempotent: true` on contact create | per-key | `operations.ts:222-228`; `apps/admin/app/api/v1/contacts/passcodes/route.ts` |
| GET | `/api/v1/messages` | bearer `messages:read` | `v1-business` | none | per-key | `operations.ts:235`; `apps/admin/app/api/v1/messages/route.ts` |

### 3.7 Appointments and calendars

| Method | Route | Auth | Tenant authz | Idempotency | Rate limiting | Evidence |
|---|---|---|---|---|---|---|
| GET, POST | `/api/appointments`, `/api/appointments/openings`, `/api/appointments/[id]/openings` | session `operatorRoute` | business | none | none | `apps/admin/app/api/appointments/route.ts:16,36`; `appointments/openings/route.ts:11` |
| POST, PUT | `/api/appointments/[id]/cancel`, `/reschedule`, `/notes` | session `operatorRoute` | business | none | none | `apps/admin/app/api/appointments/[appointmentId]/cancel/route.ts:14`; `reschedule/route.ts:15`; `notes/route.ts:17` |
| GET, POST, PATCH, DELETE | `/api/calendar/{google,calcom,calendly}/*`, `/api/time-off/*`, `/api/integrations/*` | session `operatorRoute` | business | none | none | `apps/admin/app/api/calendar/google/connect/route.ts:25`; `integrations/route.ts:67,117,133,139` |
| GET, POST | `/api/v1/availability`, `/api/v1/appointments`, `/{id}/cancel`, `/{id}/reschedule` | bearer `appointments:read/write` | `v1-business` | `idempotent: true` on create | per-key | `operations.ts:229-234` |
| GET, POST, PATCH, DELETE | `/api/v1/calendars*` | bearer `business:read/write` | `v1-business` | none | per-key | `operations.ts:206-212` |
| POST | `/api/webhooks/calcom/[connectionId]`, `/api/webhooks/calendly/[connectionId]` | `sig` | `resolver` | provider event ids | none | `apps/admin/app/api/webhooks/calcom/[connectionId]/route.ts:25`; `calendly/[connectionId]/route.ts:25` |

### 3.8 Knowledge

| Method | Route | Auth | Tenant authz | Idempotency | Rate limiting | Evidence |
|---|---|---|---|---|---|---|
| GET, POST, PATCH, DELETE | `/api/knowledge`, `/api/knowledge/[documentId]`, `/api/knowledge/snippets*`, `/api/knowledge/sources/*`, `/api/knowledge/questions*`, `/api/knowledge/embedding-status` | session `operatorRoute` | business | none | none | `apps/admin/app/api/knowledge/route.ts:15,21`; `knowledge/[documentId]/route.ts:9,15,24`; `knowledge/snippets/route.ts:10,12`; `knowledge/sources/route.ts:12`; `knowledge/sources/actions/route.ts:16` |
| PUT | `/api/uploads/content`, `/api/storage/local` | signed upload token | object ownership | single-use URL | none | `apps/admin/app/api/uploads/content/route.ts:43`; `storage/local/route.ts:35,60` |
| GET, POST, PATCH, DELETE | `/api/v1/knowledge`, `/api/v1/knowledge/{entry_id}`, `/api/v1/knowledge/sources/*`, `/api/v1/knowledge/uploads*` | bearer `knowledge:read/write` | `v1-business` | `idempotent: true` on entry create | per-key | `operations.ts:236-250`; `apps/admin/app/api/v1/knowledge/route.ts` |

### 3.9 Website chatbot / widget

| Method | Route | Auth | Tenant authz | Idempotency | Rate limiting | Evidence |
|---|---|---|---|---|---|---|
| GET | `/embed.js?key=…` | public key pattern check | appearance prelude only | none | loader limits: 120/min + 1200/hour per IP, or 3000/min shared (`widget-policy.ts:56-68`) | `apps/admin/app/embed.js/route.ts:13-38`, `:40-62` |
| GET | `/embed/[key]` (iframe page) | key in path | widget document root only | none | inherited from loader | `apps/admin/app/(app)/embed/[key]/page.tsx` |
| OPTIONS, POST | `/api/widget/session` | public `wk_live_` key + strict `Origin` | `key-scope` | none | `session`: 60/min per key + business, IP/visitor windows | `apps/admin/app/api/widget/session/route.ts:14-53`; `widget-policy.ts:20-39` |
| GET | `/api/widget/config`, `/api/widget/history`, `/api/widget/stream` | signed widget session token + `x-widget-parent-origin` | `key-scope` + visitor match | none | `config`/`history`/`stream` windows (`stream`: 600/min, 12000/hour per key) | `apps/admin/app/api/widget/config/route.ts:14-47`; `widget/history/route.ts:15`; `widget/stream/route.ts:35`; `widget-access.ts:70-85`; `widget-policy.ts:14-37` |
| POST | `/api/widget/chat` | signed session token + visitor match | `key-scope`; visitor id must equal session visitor | none at HTTP layer; usage reserved in tenant transaction | `chat`: 60/min + 600/hour per key; 60/hour + 300/day per IP and visitor | `apps/admin/app/api/widget/chat/route.ts:74-112`; `widget-policy.ts:29-37` |
| POST | `/api/widget/lead` | signed session token | `key-scope` | none | `lead` windows | `apps/admin/app/api/widget/lead/route.ts:18`; `widget-policy.ts:25` |
| GET, POST, PATCH | `/api/widget-keys`, `/api/v1/widget-keys*` | session `operatorRoute` / bearer `business:read/write` | business / `v1-business` | `idempotent: true` on create | per-key for v1 | `apps/admin/app/api/widget-keys/route.ts:41,47,61`; `operations.ts:203-205` |

### 3.10 Billing

| Method | Route | Auth | Tenant authz | Idempotency | Rate limiting | Evidence |
|---|---|---|---|---|---|---|
| GET, POST | `/api/billing`, `/api/billing/checkout`, `/api/billing/portal`, `/api/billing/cancel`, `/api/billing/extra-numbers/checkout` | session `operatorRoute` | business + billing role | domain checkout reuse keys | none | `apps/admin/app/api/billing/route.ts:14,34`; `billing/checkout/route.ts:15,27`; `billing/portal/route.ts:12`; `billing/cancel/route.ts:23` |
| GET, POST | `/api/package-billing*` (out-of-scope package surface) | session `operatorRoute` | business | none | none | `apps/admin/app/api/package-billing/route.ts` |
| GET, PATCH, POST, DELETE | `/api/v1/billing`, `/billing/checkout*`, `/billing/managed-plan`, `/billing/extra-numbers/checkout*` | bearer `billing:manage` | `v1-business`; managed-plan platform-only | `idempotent: true` on checkout creates | per-key | `operations.ts:177-184` |
| POST | `/api/webhooks/polar`, `/api/webhooks/stripe` | `sig` | `resolver` | provider id + `providerEvents` unique + outbox `dedupeKey` | none | `apps/admin/app/api/webhooks/polar/route.ts:61-129`; `webhooks/stripe/route.ts:33` |

### 3.11 Usage and analytics

| Method | Route | Auth | Tenant authz | Idempotency | Rate limiting | Evidence |
|---|---|---|---|---|---|---|
| GET | `/api/usage` | session `operatorRoute` | business | none | none | `apps/admin/app/api/usage/route.ts:8-11` |
| GET | `/api/analytics` | session `operatorRoute` | business | none | range/granularity caps (≤500 buckets) | `apps/admin/app/api/analytics/route.ts:16-29` |
| GET | `/api/dashboard`, `/api/activation` | session `operatorRoute` | business | none | none | `apps/admin/app/api/dashboard/route.ts:34`; `activation/route.ts:17` |
| GET | `/api/realtime` | session `operatorRoute` | business | none | none | `apps/admin/app/api/realtime/route.ts:9` |

There are **no v1 usage or analytics operations** in the registry (`operations.ts:161-297`); these exist only as dashboard routes today.

### 3.12 Platform administration (direct-SaaS subset)

| Method | Route | Auth | Tenant authz | Idempotency | Rate limiting | Evidence |
|---|---|---|---|---|---|---|
| GET, POST, PATCH, DELETE | `/api/api-keys`, `/api/api-keys/[apiKeyId]` | session `operatorRoute` | business | none | none | `apps/admin/app/api/api-keys/route.ts:8,11`; `api-keys/[apiKeyId]/route.ts:10,17` |
| GET, POST | `/api/oauth-grants`, `/api/oauth-grants/[grantId]` (DELETE), `/api/oauth/consent` (POST) | session `operatorRoute` | business | none | none | `apps/admin/app/api/oauth-grants/route.ts:9`; `oauth-grants/[grantId]/route.ts:11`; `oauth/consent/route.ts:10` |
| GET, POST | `/api/branding`, `/api/branding/initial`, `/api/branding/logo` | session / host | deployment-level | none | none | `apps/admin/app/api/branding/route.ts:10`; `branding/initial/route.ts:49`; `branding/logo/route.ts:23` |
| GET | `/api/health/live`, `/api/health/ready` | public | none | none | none | `apps/admin/app/api/health/live/route.ts`; `health/ready/route.ts:10` |
| GET | `/api/internal/finance/export` | internal secret/role | cross-business finance role | none | none | `apps/admin/app/api/internal/finance/export/route.ts:60`; `packages/db/src/cli.ts:260-267` |
| GET, POST, PATCH, DELETE | `/api/webhook-endpoints*`, `/api/webhook-deliveries/[id]/resend` | session `operatorRoute` | business | none | none | `apps/admin/app/api/webhook-endpoints/route.ts:8,11`; `webhook-endpoints/[endpointId]/route.ts:10,24`; `webhook-deliveries/[deliveryId]/resend/route.ts:10` |
| GET, POST | `/api/v1/webhooks*` | bearer `webhooks:manage` | `v1-business` | **not idempotent** on create (secret would be stored in replay record) | per-key | `operations.ts:251-257` |

---

## 4. PROPOSED endpoints (FUTURE — not implemented)

All endpoints in this section are **PROPOSED / FUTURE**. They are designed to **reuse existing route handlers and domain operations** where possible (noted in each row). They are not present in the tree. No partner-only operation is proposed. No price or entitlement values are introduced.

**Common PROPOSED conventions** (apply to every row unless the row overrides them):

- **Auth:** `Bearer <lsk_…>` per-business v1 key, or platform key (`lsp_…`) with `Callivio-Business: <uuid>`; reuse `handleApiRequest` (`public-api/http.ts:154-268`).
- **Tenant authorization:** reuse the existing v1 checks — `apiOperations[op].scope` (`http.ts:181`), header cross-check (`:186-195`), `requirePlatformBusinessAccess` for platform keys (`:229`). Handlers must never take a client `agentId` as authoritative; server resolves it (see `schema/index.ts:799-824` and DB architecture §6.3).
- **Error responses:** `400 invalid_request`, `401 unauthorized`, `403 forbidden` / `insufficient_scope`, `404 not_found`, `409 conflict` where noted, `429 rate_limited`, `503 rate_limit_unavailable`, `500 internal_error` (full registry `packages/shared/src/publicApi/schemas.ts:30-59`).
- **Rate limiting:** reuse `enforceApiRateLimit` — fixed 60 s window per key id, default `PUBLIC_API_RATE_LIMIT_PER_MINUTE`, `X-RateLimit-*` headers (`public-api/rate-limit.ts:16-63`; `http.ts:103-106`).
- **Idempotency:** reuse `runIdempotent` + `Idempotency-Key` with stored response (`http.ts:240-268`). Creates that send email or create money/claim side effects require the header; safe reads ignore it.

### 4.1 Auth (PROPOSED)

| Method / route (PROPOSED) | Purpose | Auth | Tenant authz | Request schema | Response schema | Errors | Idempotency | Rate limit |
|---|---|---|---|---|---|---|---|---|
| POST `/api/v1/auth/session/verify` | Verify a Better Auth session cookie for an embedded integration and return the active business | session cookie (reuse `requireApiSession`) | `business` via `signedInRoute` | `{}` (no body) | `{ data: { userId: uuid, activeBusinessId: uuid | null } }` | 401, 404 | none (read) | existing Better Auth + v1 per-key |
| GET `/api/v1/me/permissions` | Return the caller's scopes and business role | bearer, scope `business:read` | `v1-business` | query `{}` | `{ data: { businessId: uuid, scopes: string[], role: string } }` | 400, 401, 403, 429, 500 | none | per-key |

### 4.2 Businesses (PROPOSED)

| Method / route (PROPOSED) | Purpose | Auth | Tenant authz | Request schema | Response schema | Errors | Idempotency | Rate limit |
|---|---|---|---|---|---|---|---|---|
| GET `/api/v1/business/settings` | Return hours, closures and locale, reusing `getBusiness` | bearer `business:read` | `v1-business` | query `{}` | `{ data: { timezone: string, defaultLocale: string, hours: Array<{day:string,open:string,close:string}>, closures: string[] } }` | standard + 404 | none | per-key |
| PATCH `/api/v1/business/hours` | Replace the week's opening hours (existing `PATCH /business` behaviour) | bearer `business:write` | `v1-business` | `{ hours: Array<{ day: "mon".."sun", open: "HH:mm", close: "HH:mm" }> }` | `{ data: Business }` (existing component) | standard + 409 invalid window | none | per-key |

### 4.3 Agents (PROPOSED)

| Method / route (PROPOSED) | Purpose | Auth | Tenant authz | Request schema | Response schema | Errors | Idempotency | Rate limit |
|---|---|---|---|---|---|---|---|---|
| POST `/api/v1/agents` | Create a second agent, reusing the dashboard `POST /api/agents` handler via the v1 wrapper | bearer `business:write` | `v1-business`; server assigns business | `{ name: string, greeting: string, tone: string, bookingPolicy: string, transferMode: string, isDefault?: boolean }` | `{ data: Agent }` (201) | standard + 409 default-exists | **required** | per-key |
| PATCH `/api/v1/agents/{agent_id}` | Update agent instructions, reusing `/api/agents/[agentId]` PATCH | bearer `business:write` | `v1-business` + agent belongs to resolved business | `{ name?: string, greeting?: string, tone?: string, transferNumber?: string | null }` | `{ data: Agent }` | standard + 404 | none (partial update already safe) | per-key |
| DELETE `/api/v1/agents/{agent_id}` | Archive an agent (reuse dashboard DELETE) | bearer `business:write` | `v1-business` + composite FK check (`schema/index.ts:795`) | path `{ agent_id: uuid }` | `{ data: { id: uuid, archived: true } }` | standard + 409 agent still on a number | **recommended** | per-key |

### 4.4 Phone numbers (PROPOSED)

| Method / route (PROPOSED) | Purpose | Auth | Tenant authz | Request schema | Response schema | Errors | Idempotency | Rate limit |
|---|---|---|---|---|---|---|---|---|
| GET `/api/v1/phone-numbers/{phone_number_id}` | Return one number with its resolved agent (server-side resolution) | bearer `phone_numbers:manage` | `v1-business`; `businessId` from key, not body | path `{ phone_number_id: uuid }` | `{ data: { id: uuid, e164: string, carrier: string, status: string, agentId: uuid } }` | standard + 404 | none | per-key |
| POST `/api/v1/phone-numbers/{phone_number_id}/assign-agent` | Bind a number to another agent of the same business (reuse composite FK guard) | bearer `phone_numbers:manage` | `v1-business`; `agentId` validated against resolved business | `{ agentId: uuid }` | `{ data: PhoneNumber }` | 400, 403, 404, 409 (agent not in business), 429, 500 | **required** | per-key |

### 4.5 Calls (PROPOSED)

| Method / route (PROPOSED) | Purpose | Auth | Tenant authz | Request schema | Response schema | Errors | Idempotency | Rate limit |
|---|---|---|---|---|---|---|---|---|
| GET `/api/v1/calls/{call_id}/recording` | Return a short-lived recording URL, reusing `/api/calls/[callId]/recording` | bearer `calls:read` | `v1-business` + call ownership | path `{ call_id: uuid }` | `{ data: { url: string, expiresAt: string } }` | standard + 404 | none | per-key |
| GET `/api/v1/calls/{call_id}/transcript` | Return transcript turns (already part of `getCall`) | bearer `calls:read` | `v1-business` + call ownership | query `{ cursor?: string, limit?: number }` | `{ data: Array<{ sequence: number, speaker: string, text: string }>, next_cursor: string | null }` | standard + 404 | none | per-key |

### 4.6 Contacts and conversations (PROPOSED)

| Method / route (PROPOSED) | Purpose | Auth | Tenant authz | Request schema | Response schema | Errors | Idempotency | Rate limit |
|---|---|---|---|---|---|---|---|---|
| GET `/api/v1/contacts/{contact_id}/appointments` | List a contact's appointments (reuse `listAppointments` with `contact_id`) | bearer `appointments:read` | `v1-business` + contact ownership | query `contact_id` from path, `status?`, `limit?`, `cursor?` | `{ data: Array<Appointment>, next_cursor, has_more }` | standard + 404 | none | per-key |
| GET `/api/v1/conversations` | List conversations (dashboard `/api/inbox` domain query) | bearer `messages:read` | `v1-business`; channel filter | query `{ status?: string, channel?: string, limit?, cursor? }` | `{ data: Array<{ id: uuid, channel: string, status: string, contactId: uuid | null, widgetVisitorId: uuid | null }>, next_cursor, has_more }` | standard | none | per-key |
| GET `/api/v1/conversations/{conversation_id}/messages` | List messages in one conversation | bearer `messages:read` | `v1-business` + conversation ownership | query `{ limit?, cursor? }` | `{ data: Array<Message>, next_cursor, has_more }` | standard + 404 | none | per-key |

### 4.7 Appointments (PROPOSED)

| Method / route (PROPOSED) | Purpose | Auth | Tenant authz | Request schema | Response schema | Errors | Idempotency | Rate limit |
|---|---|---|---|---|---|---|---|---|
| PATCH `/api/v1/appointments/{appointment_id}` | Update internal/caller-visible notes, reusing `/api/appointments/[id]/notes` | bearer `appointments:write` | `v1-business` + appointment ownership | `{ notes?: string, internalNotes?: string }` | `{ data: Appointment }` | standard + 404 | none | per-key |
| GET `/api/v1/appointments/{appointment_id}/openings` | Alternative slots for a reschedule (reuse dashboard openings handler) | bearer `appointments:read` | `v1-business` + appointment ownership | query `{ from: date, to: date }` | `{ data: Array<{ startsAt: string, staffId: uuid | null }> }` | standard + 409 if booking off | none | per-key |

### 4.8 Knowledge (PROPOSED)

| Method / route (PROPOSED) | Purpose | Auth | Tenant authz | Request schema | Response schema | Errors | Idempotency | Rate limit |
|---|---|---|---|---|---|---|---|---|
| POST `/api/v1/knowledge/snippets` | Add a FAQ/snippet (reuse `/api/knowledge/snippets` POST) | bearer `knowledge:write` | `v1-business` | `{ title: string, content: string, tags?: string[], priority?: number, active?: boolean }` | `{ data: { id: uuid, title: string, active: boolean } }` (201) | standard + 409 plan limit | **required** | per-key |
| GET `/api/v1/knowledge/questions` | List unanswered questions (reuse dashboard questions handler) | bearer `knowledge:read` | `v1-business` | query `{ status?: "open" \| "dismissed", limit?, cursor? }` | `{ data: Array<{ id: uuid, question: string, timesAsked: number }>, next_cursor, has_more }` | standard | none | per-key |

### 4.9 Website chatbot / widget (PROPOSED)

| Method / route (PROPOSED) | Purpose | Auth | Tenant authz | Request schema | Response schema | Errors | Idempotency | Rate limit |
|---|---|---|---|---|---|---|---|---|
| POST `/api/v1/widget-keys/{widget_key_id}/rotate` | Rotate a widget key secret, reusing widget-key update handler | bearer `business:write` | `v1-business` + key ownership | path `{ widget_key_id: uuid }`, `{}` | `{ data: { id: uuid, scriptTag: string, keyValue: string } }` (key shown once) | standard + 404 | **required** | per-key |
| POST `/api/widget/lead` *(existing route, PROPOSED hardening)* | Accept agent-side lead submission with a dedupe key | existing signed widget session | `key-scope` + visitor match | existing body **+** `{ clientMutationId?: string }` | unchanged | 400, 401, 403, 429, 503 | **PROPOSED:** optional `clientMutationId` dedupe via `idempotencyKeys` | existing `lead` windows (`widget-policy.ts:25`) |

### 4.10 Billing (PROPOSED)

| Method / route (PROPOSED) | Purpose | Auth | Tenant authz | Request schema | Response schema | Errors | Idempotency | Rate limit |
|---|---|---|---|---|---|---|---|---|
| GET `/api/v1/billing/transactions` | List billing transactions from `billingTransactions` (reuse finance read logic) | bearer `billing:manage` | `v1-business` | query `{ limit?, cursor? }` | `{ data: Array<{ id: uuid, kind: string, status: string, amountCents: number, currency: string, occurredAt: string }>, next_cursor, has_more }` | standard | none | per-key |

No price, plan or allowance values are defined by this proposal; the existing catalog remains in `packages/shared/src/billing.ts`.

### 4.11 Usage (PROPOSED)

| Method / route (PROPOSED) | Purpose | Auth | Tenant authz | Request schema | Response schema | Errors | Idempotency | Rate limit |
|---|---|---|---|---|---|---|---|---|
| GET `/api/v1/usage` | Expose the dashboard `/api/usage` allowance snapshot to v1 | bearer `business:read` | `v1-business` | query `{}` | `{ data: { periodKey: string, voiceSeconds: number, chatSessions: number, blocked: string[] } }` | standard | none | per-key |

### 4.12 Analytics (PROPOSED)

| Method / route (PROPOSED) | Purpose | Auth | Tenant authz | Request schema | Response schema | Errors | Idempotency | Rate limit |
|---|---|---|---|---|---|---|---|---|
| GET `/api/v1/analytics` | Expose `getAnalytics` to v1 with the same caps as `/api/analytics` | bearer `business:read` | `v1-business` | query `{ from?: date-time, to?: date-time, days?: number (1-365), granularity?: "hour"\|"day"\|"week"\|"month" }` | `{ data: { points: Array<{ bucket: string, calls: number, messages: number }>, previous: Array<...> } }` | standard + 400 range too large | none | per-key |

### 4.13 Platform administration (PROPOSED — direct SaaS only)

| Method / route (PROPOSED) | Purpose | Auth | Tenant authz | Request schema | Response schema | Errors | Idempotency | Rate limit |
|---|---|---|---|---|---|---|---|---|
| GET `/api/v1/platform/businesses` | List businesses in the operator's group (reuse `listBusinesses`) | platform key `business:read`, `business: "none"` | platform key group only | query `{ limit?, cursor? }` | `{ data: Array<BusinessSummary>, next_cursor, has_more }` | standard + 403 for non-platform keys | none | per-key |
| GET `/api/v1/platform/health` | Liveness/readiness probe (reuse `/api/health/*`) | internal token or platform key | none | query `{}` | `{ data: { live: boolean, ready: boolean, role: string } }` | 401, 503, 500 | none | per-key |

**Explicitly NOT proposed:** any `/api/v1/partner/*` operation, partner domain/brand/template/package/billing/pool/demo endpoints, affiliate endpoints, white-label or self-hosted licensing endpoints. They exist in the tree (`operations.ts:258-296`) but are out of the CALLIVIO AI product target.

---

## 5. Diagram H — Website chatbot request flow

```mermaid
flowchart TD
  Site[Publisher website] -->|script tag: /embed.js?key=wk_live_…| Loader["/embed.js (EXISTING)\nloader lookup rate limit\nappearance prelude + IIFE"]
  Loader -->|iframe src| Iframe["/(app)/embed/[key] (EXISTING)\nwidget document root, forced light"]
  Iframe -->|POST /api/widget/session\n{widgetKey, visitorId} + Origin| Session["widget/session (EXISTING)\nstrict origin check\nkey hash -> business + agent\nregister visitor + signed token"]
  Session -->|token| Iframe
  Iframe -->|GET /api/widget/config| Config["widget/config (EXISTING)\nsnapshot + allowances"]
  Iframe -->|POST /api/widget/chat\nBearer session token + visitorId| Chat["widget/chat (EXISTING)\nvisitor match + rate limits\nreserve chat usage in tx"]
  Chat --> Agent["agent-core ToolLoopAgent\n+ model / instructions / tools\n(EXISTING)"]
  Agent --> DB[("PostgreSQL via withBusinessTransaction\nconversations, messages,\nknowledge, billingUsageEvents")]
  Agent -->|UI message stream| Chat
  Chat -->|stream to iframe| Iframe
  Iframe -->|GET /api/widget/history + /stream (SSE)| Hist["widget/history + widget/stream (EXISTING)"]
  Iframe -->|POST /api/widget/lead| Lead["widget/lead (EXISTING)"]
  Iframe -->|WebRTC voice| Voice["/api/voice/live/session (EXISTING)\n-> GPT-Live + worker"]

  Proposed1["PROPOSED: widget/lead clientMutationId dedupe\nvia idempotencyKeys"] -.-> Lead
  Proposed2["PROPOSED: single DEFINER resolver returning\nbusiness + agent for the key"] -.-> Session
  Proposed3["PROPOSED: v1 widget-key rotate/{id}\nreusing existing update handler"] -.-> Loader
```

Key existing guarantees in that flow: the key is never a database credential — it is hashed and resolved to a business/agent in a worker-context transaction (`apps/admin/src/lib/widget-access.ts:30-68`); the session token is verified on every subsequent request and its origin compared with `x-widget-parent-origin` (`:70-85`); chat usage is reserved inside a `withBusinessTransaction` before generation (`apps/admin/app/api/widget/chat/route.ts:109-112`); and the widget's public routes never refresh the business snapshot (`apps/admin/app/api/widget/config/route.ts:31-32`).

---

## 6. API error contract (EXISTING)

```json
{ "error": { "code": "invalid_request", "message": "…", "details": [ { "path": "field", "message": "…" } ] } }
```

- The schema is `apiErrorSchema` with a closed enum of codes: `invalid_request`, `unauthorized`, `forbidden`, `insufficient_scope`, `not_found`, `conflict`, `idempotency_key_reused`, `idempotency_request_in_progress`, `booking_disabled`, `booking_requires_confirmation`, `slot_unavailable`, `rate_limited`, `rate_limit_unavailable`, `method_not_allowed`, `internal_error`, `business_required`, `key_owner_inactive`, `plan_limit_reached`, `phone_numbers_unavailable` (`packages/shared/src/publicApi/schemas.ts:30-59`).
- `apiError()` builds that shape (`public-api/http.ts:88-90`); `methodNotAllowed()` adds an `Allow` header (`:94-97`); `missingIdempotencyKey()` returns `400 invalid_request` with a `details` entry (`:99-101`).
- `errorResponse()` maps `PublicApiError` directly, 403 → `forbidden`, 404 → `not_found`, 4xx → `invalid_request`, and 5xx → `internal_error` with a random reference id returned in `x-error-id` and logged out of band (`:108-119`).
- Rate-limited responses carry `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` and `Retry-After` (`:103-106`, `:198-201`).
- Replayed idempotent responses carry `Idempotent-Replayed: true` (`:268`).
- Dashboard routes use a separate `jsonError`/`asApiResponse` shape via `apps/admin/src/lib/api-helpers.ts` and `apps/admin/src/lib/operator-request.ts:117-125`.

---

## 7. Webhook and idempotency patterns actually used (EXISTING)

| Pattern | Mechanism | Evidence |
|---|---|---|
| **Provider event dedupe** | Inbound webhook stores `(provider, provider_event_id)`; unique index makes a second delivery a no-op. Polar reports `{ accepted: true, duplicate: true }` instead of reprocessing. | `packages/db/src/schema/index.ts:2104-2123` (`:2119` unique); `apps/admin/app/api/webhooks/polar/route.ts:121-129` |
| **Tenant resolution before write** | `SECURITY DEFINER` resolvers map phone/call/message ids to a business with pinned `search_path` and no PUBLIC execute; the subsequent business-scoped write runs in `withBusinessTransaction`. | `packages/db/migrations/0003_resolvers.sql:1-87`; `apps/admin/app/api/webhooks/polar/route.ts:110-129` |
| **Outbox dedupe** | Domain writes and outbox rows commit in the same transaction. `dedupeKey` is globally unique; `enqueueOutbox` uses `ON CONFLICT DO NOTHING` and reads back the existing id. Claiming uses `FOR UPDATE SKIP LOCKED`, a fresh lock token per claim, 10-attempt cap, dead-letter and pruning. | `packages/db/src/outbox.ts:10-14`, `:27-62`, `:66-105`, `:107-137`, `:148-162`; `schema/index.ts:2125-2152` |
| **Deterministic reconciliation keys** | Polar reconciliation uses `provider-event:<event id>:billing` as the outbox dedupe key, so two deliveries cannot enqueue two reconciliations. | `apps/admin/app/api/webhooks/polar/route.ts:124` |
| **REST `Idempotency-Key`** | `handleApiRequest` validates the header, hashes body (+ path for resource-specific ops), scopes the key per business for platform keys, stores the response in `idempotencyKeys` with the mutation in one transaction, and replays byte-for-byte with `Idempotent-Replayed: true`. PIN and webhook-secret routes deliberately ignore it so no secret/secret-equivalent is stored. | `apps/admin/src/lib/public-api/http.ts:240-268`; `operations.ts:145`, `:201-202`, `:226-228`, `:252-253`; `schema/index.ts:2088-2102` |
| **One-event-per-period keys** | Widget chat alerts and similar notifications use stable `eventKey` values so retries collapse to one alert. | `apps/admin/app/api/widget/chat/route.ts:97-104` |

---

## 8. Boundaries

- Everything in §4 is **PROPOSED / FUTURE**; reusing an existing handler means "delegate to it in a later milestone", not "it exists now".
- No partner, white-label, affiliate, reseller or self-hosted endpoint is proposed.
- No prices, discounts, plan limits or commercial terms are introduced.
- This document changes no code, configuration, schema, migration or Git state.
