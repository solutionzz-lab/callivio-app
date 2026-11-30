# CALLIVIO AI — Business Onboarding (PROMPT 04/60)

> Product: CALLIVIO AI — "Every Call. Every Opportunity."
> Operator: 100Solutionz Lab
> Scope: polish and validation around the existing onboarding wizard. No stage table, business model or telephony flow was rebuilt.

## 1. Existing onboarding architecture (verified)

Source: `packages/shared/src/onboardingStages.ts`, `apps/admin/src/components/onboarding-route-shell.tsx`, `app/(onboarding)/**`.

- Stored stages: `create_business`, `website`, `language`, `verify_phone`, `phone_number`, `phone_number_claiming`, `attribution`, `meet`, `choose_plan`, `complete`.
- Direct-SaaS path: `create_business → website → language → phone_number → attribution → meet → choose_plan → complete`. Partner/activity paths exist and are preserved unchanged.
- The progress dots count is 6 for a direct business; language and the website-reading wait share the website dot, and plans share the meet dot (`onboardingStages.ts:99-106`). The prompt's six conceptual steps map onto these dots.
- Progress is **backend state** on the business row (`onboardingStage`), not browser state. `OnboardingRouteShell` reads it, redirects stale back-navigation forward, and surfaces Sign out / Back to dashboard only when the workspace list is ready.
- Every surface writes through existing APIs (`/api/businesses`, `/api/onboarding/stage`, `/api/onboarding/phone-numbers/*`, `/api/agent/*`, knowledge APIs). No local-only success state was introduced.

## 2. Prompt 04 changes

- **Configurable business type** — added `BUSINESS_TYPES` in `packages/shared/src/businessTypes.ts` and exported it from the shared index. Categories are stable ids (`salon_spa`, `beauty_wellness`, `service_company`) with translated labels. The onboarding business step now shows a real `Select` and sends the chosen id to `POST /api/businesses` / `PATCH /api/businesses`; previously the id was hardcoded to `service_company`.
- **Clearer progress** — `ReplacementOnboardingShell` now renders a translated `Step X of Y` label above the existing dots (`shell.stepLabel` in all four locales).
- **Product branding** — auth and onboarding shells can render the CALLIVIO lockup via `showProductBrand`, using the Prompt 03 component rather than a new brand asset.
- **Copy** — business-category copy added under `businessSetup.*` in `onboarding.json` for en/fr/es/sr.

No route, schema, migration, membership rule or telephony provider changed.

## 3. Step mapping to the requested experience

| Requested step | Existing implementation | Status |
|---|---|---|
| 1 — Business Profile | Business name + timezone + new business-type selector. Website, phone, country/address are not collected here; phone/country appear at the number step and website at the website step. | Partial full fields pending API/schema review |
| 2 — Business Information | Website step (URL + public-content import via Firecrawl when configured), language step, knowledge/reading surfaces. Services, hours and FAQs are handled through existing business/agent knowledge surfaces. | Reused; not a single new screen |
| 3 — AI Receptionist Setup | `onboarding-meet-surface.tsx` configures agent name, greeting, voice (from provider options) and language; agent rules/knowledge cover instructions and FAQs. | Reused |
| 4 — Phone Number Setup | `onboarding-number-surface.tsx` performs real country/area search, signed offer, explicit claim, worker provisioning and assignment. When unavailable, the fallback can save the step as pending/skip. Existing-number forwarding is supported through the existing `/setup/forwarding` path, not faked here. | Implemented; two-optionChoice screen pending |
| 5 — Business Knowledge Setup | Website import exists and is SSRF-guarded (`urlSafety.ts`), with review/wait surfaces; manual FAQ/service entry exists in business/agent knowledge. | Reused |
| 6 — Review & Complete | `meet → choose_plan → complete` provides the existing completion path; no dedicated single-review summary screen exists. | Pending; not fabricated |

## 4. Ownership and tenant isolation

- Business creation remains server-side: `POST /api/businesses` resolves the user from the session and calls `createBusiness` in a transaction with `withBusinessTransaction`.
- Client-supplied `businessId` is always checked against the session and capabilities in existing operators (`operator-request.ts`, `public-api/http.ts`); onboarding surfaces pass it only as a query parameter to already-authorized endpoints.
- New membership roles are not invented; the existing `createBusiness` membership assignment is used.
- Duplicate signup and duplicate business handling remain in the existing backend; no parallel model was added.
- Cross-tenant onboarding modification tests remain the authoritative check (`replacement-onboarding-check.ts` and related certification scripts).

## 5. Onboarding state model

- `NOT_STARTED`, `IN_PROGRESS`, `ACTION_REQUIRED`, `COMPLETED` are represented by the existing stage enum plus business `active`/plan state; a new status column was **not** introduced without a verified requirement.
- Refresh and sign-out/sign-in preserve progress because the stage is persisted on the business row.
- Users cannot bypass mandatory backend validation by editing frontend state: stage writes and data writes are server-authorised, and `OnboardingRouteShell` pushes stale pages forward.
- Optional tasks (phone number when unavailable, website import when not configured) can remain pending without falsely marking the business active.

## 6. Phone setup behavior

- No number is purchased without the existing explicit claim action and signed offer.
- Claims create durable outbox work; the worker performs carrier provisioning and only then assigns the number to the business and agent.
- Twilio/Telnyx routing remains behind the existing `createTelephony` abstraction.
- Carrier forwarding fees are external to CALLIVIO and are not quoted or charged by this UI.
- The UI does not ask for carrier passwords or account credentials.
- Dedicated per-business numbers remain the architecture; no shared destination number was introduced.

## 7. Website import security

The existing importer (`packages/providers/src/crawling/{urlSafety,firecrawl}.ts`) blocks localhost and private/loopback/link-local/metadata IP ranges, rejects redirects to blocked hosts, confines pagination to the original origin/path, and parses only public page content. No imported script is executed. If `FIRECRAWL_API_KEY` is absent, the importer is not represented as working.

## 8. Known limitations and pending decisions

- Single dedicated review-and-complete screen is not present.
- Full Step 1 field set (work email, phone, country, full address) requires a verified schema/API change and is documented, not implemented with fake fields.
- Existing-number forwarding is reachable from the setup guide, not presented as a first-class onboarding choice yet.
- Mandatory email verification and operator MFA remain pending security decisions.
- No new database migration was executed in this milestone.
