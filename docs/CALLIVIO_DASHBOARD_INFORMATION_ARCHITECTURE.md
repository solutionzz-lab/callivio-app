# CALLIVIO AI — Dashboard Information Architecture

> Product: **CALLIVIO AI** — "Every Call. Every Opportunity."
> Operator: **100Solutionz Lab**
> Status of this milestone: **documentation only**. No UI code, route, locale file, theme token, component, schema, migration, or Git state was changed. No UI implementation is authorized in this milestone (CD-18).
> Companion documents: `docs/CALLIVIO_REPOSITORY_AUDIT.md`, `docs/CALLIVIO_IMPLEMENTATION_DECISIONS.md`, `docs/CALLIVIO_TECHNICAL_ARCHITECTURE.md`.

## 1. Purpose and framing

This document maps the **proposed** CALLIVIO AI dashboard navigation onto what actually exists in `apps/admin` today, so a later design milestone can reuse working screens instead of rebuilding them. It also defines the exact control points for a future premium **LIGHT** SaaS design without implementing any of it.

Three labels are used throughout:

| Label | Meaning |
|---|---|
| **EXISTING** | Route/screen verified in source. Reusable as-is or with capability filtering. |
| **PARTIAL** | Data/API/component exists, but not as a dedicated screen with the proposed name. |
| **PROPOSED / FUTURE** | No such screen exists. Requires IA approval and a later implementation milestone. |

**GATE** marks an existing surface belonging to the out-of-scope partner / affiliate / white-label / self-hosted product model (CD-10, PD-08). It is preserved in code but must be hidden by default for direct-subscription CALLIVIO AI.

No prices, plan allowances, or final product names are asserted here (CD-13, BA-01–BA-05).

---

## 2. Existing route map (verified)

The audit's §6 route map was checked against the filesystem. Route groups and their documents:

| Group | Document root | Verified major routes |
|---|---|---|
| `(dashboard)` | `root-document.tsx` | `/` (home), `/inbox`, `/appointments`, `/contacts[/[contactId]]`, `/analytics`, `/agents` + `/agents/[agentId]/{shared,rules,knowledge,channels,channels/phone,channels/widget}`, `/agents/primary/[[...rest]]`, `/business/{knowledge,services,employees,integrations}`, `/workspace/{team,usage,billing,subscription,webhooks,api-keys,partner-access}`, `/account/{appearance,notifications}`, `/settings`, `/setup-guide`, `/demos`, `/affiliate` (GATE) |
| `(app)` | `widget-document.tsx` | `/embed/[key]` (widget iframe; forced light, no analytics) |
| `(marketing)` | `root-document.tsx` | `/site/[locale]/…` including `pricing`, `pricing/self-hosted` (GATE), `features[/mcp]`, `solutions/*`, `about`, `blog`, `docs/api`, `affiliate-program` (GATE), `white-label` (GATE), `privacy`, `terms`, `cookie-policy`, `search`, `changelog`, `missed-call-revenue-calculator` |
| `(partner)` | `root-document.tsx` | `/partner`, `/partner/{login,signup,accept-invite}`, `/partner/[partnerId]/{templates,team,settings,payments,packages,demos,businesses,branding,billing,api-keys}` — **GATE** |
| `(partner-site)` | `root-document.tsx` | white-label copies of public auth pages — **GATE** |
| `(sensitive)` | `root-document.tsx` | verify-email, reset-password/[token], oauth/consent, demo/[token], check-in/[token], unsubscribe/[token] |
| `(public)` | `root-document.tsx` | login, signup, forgot-password, reset-password, accept-invite, claim-demo, confirm-email-change |
| `(onboarding)` | `root-document.tsx` | `/onboarding/{business,brand,website,language,reading,number,verify-phone[/code],attribution,meet,plan,billing/success}` |

**Correction carried from the technical architecture doc:** onboarding's direct path has **7 authoritative stages**, not the audit's "6 steps"; the value 6 is the **progress-dot count** (`packages/shared/src/onboardingStages.ts:28,99-106`). See `CALLIVIO_TECHNICAL_ARCHITECTURE.md §6.1`.

There is **no** root `apps/admin/app/layout.tsx`; each route group renders its own document root (`root-document.tsx:18-45`, `widget-document.tsx:12-30`). There are **no** dedicated `/calls`, `/messages`, `/leads`, `/calendar`, `/recordings`, `/transcripts`, `/transfers`, `/invoices`, or platform-admin screens.

---

## 3. Existing navigation definition (verified)

### 3.1 Workspace sidebar

The operator sidebar is built in `src/components/navigation/navigation-sidebar.tsx:115-145`:

- `SidebarHeader`: workspace switcher, notification bell, search (`:121-128`).
- `SidebarContent`: one workspace menu at root level; opening **Agents**, **Business**, or **Settings** swaps the middle panel for that section's menu with a back row (`:129-137`, `:82-108`).
- `SidebarFooter`: number trial card + account menu (`:138-141`).
- Three visual groups separated by lines: (1) home + inbox; (2) appointments, contacts, analytics; (3) agents, business, settings (`navigation-sidebar.tsx:70-79`).

### 3.2 Nav links

`src/components/navigation/nav-group.tsx:42-71` defines `NavLinkId` and the link table:

| ID | Route | Notes |
|---|---|---|
| `home` | `/` | exact-active |
| `inbox` | `/inbox` | unified calls + messages |
| `appointments` | `/appointments` | carries a new-bookings badge |
| `contacts` | `/contacts` | — |
| `analytics` | `/analytics` | — |
| `agents` | `/agents` or the primary agent | with several agents, lists up to 6 (`LISTED_AGENTS`, `navigation-sidebar.tsx:23-24`) |
| `business` | first allowed `/business/*` page | opens the Business submenu |
| `settings` | first allowed workspace/account page | opens the Settings submenu |

Rows are filtered by capability via `allowed(...)` → `can(pageCapability(href))` (`nav-group.tsx:70`). The nav label strings come from the `nav` i18n namespace (`useTranslation("nav")`, `:49`).

### 3.3 Settings / Business submenus

`src/lib/settings-pages.ts` is the authoritative fixed-page list:

| List | Pages |
|---|---|
| `ACCOUNT_PAGES` (`:22-26`) | `/account`, `/account/appearance`, `/account/notifications` |
| `BUSINESS_PAGES` (`:28-34`) | `/business`, `/business/knowledge`, `/business/services`, `/business/employees`, `/business/integrations` |
| `WORKSPACE_PAGES` (`:36-44`) | `/workspace/team`, `/workspace/usage`, `/workspace/billing`, `/workspace/subscription` *(partner-only)*, `/workspace/webhooks`, `/workspace/api-keys`, `/workspace/partner-access` *(partner-only)* |

`visibleSettingsPages` hides `partnerBusinessOnly` pages for direct businesses (`:46-49`). **Direct-SaaS implication:** `/workspace/subscription` and `/workspace/partner-access` are partner-scoped today; a direct subscription screen must be provided or the billing destination re-pointed (PROPOSED).

---

## 4. Reusable screen inventory by capability

Before the comparison table, here is what a future IA can actually reuse.

| Capability needed by proposed nav | Existing screen(s) | Existing data/API | Reuse vs gap |
|---|---|---|---|
| Home / activity | `app/(dashboard)/page.tsx`, `live-overview-surface.tsx`, `/inbox` | calls, messages, conversations, usage | Reuse cards + skeletons; a dedicated Activity list is PROPOSED |
| Performance / call analytics | `/analytics`, `analytics-charts` | `api/analytics/**`, `analytics.ts` | Reuse charts; split views PROPOSED |
| AI agents | `/agents`, `/agents/[agentId]/*` | agents, agentRules, capabilities | Strong reuse |
| Phone numbers | `/agents/[agentId]/channels/phone`, setup guide, number trial card | phoneNumbers, claims APIs, `/api/onboarding/phone-numbers/*` | Agent-scoped; a business-wide number list is PARTIAL |
| Call history / recordings / transcripts / transfers | rows inside `/inbox` | `/api/v1/calls`, `/api/calls/[callId]/recording/{route,audio}`, transcripts, `transferState` | Data + API exist; **no dedicated screens** |
| Contacts / conversations | `/contacts[/[contactId]]`, `/inbox` | contacts, conversations (`web_chat` keyed on `widgetVisitorId`), messages | Strong reuse; Leads is undecided (BA-10) |
| Appointments / calendar | `/appointments` | booking domain, `api/calendar/{google,calcom,calendly}`, time-off | Appointments strong; standalone Calendar PARTIAL |
| Knowledge / business info | `/business/knowledge`, `/agents/[agentId]/knowledge`, `/business` | knowledgeDocuments/Chunks/Snippets, business snapshot | Strong reuse; FAQs PROPOSED |
| Widget | `/agents/[agentId]/channels/widget` | widgetKeys, `api/widget/**`, `/embed.js` | Widget config exists; installation guide PARTIAL |
| Usage / billing | `/workspace/usage`, `/workspace/billing` | billingUsageEvents/Months, Polar | Usage strong; Subscription partner-scoped; Invoices PROPOSED |
| Settings | `/business`, `/workspace/team`, `/account/notifications`, `/business/integrations` | business profile, memberships, notification prefs | Strong reuse; Security screen PROPOSED |
| Administration | partner console (`/partner/**`, GATE) | `/api/v1/businesses`, `/api/v1/users`, health endpoints | **No direct-SaaS platform screens exist** |

---

## 5. Proposed navigation vs existing routes

Every proposed item is mapped below. "PROPOSED new route" means **no screen exists**; the reuse column names the parts a later milestone should build on.

### OVERVIEW

| Proposed item | Existing route / status | Reuse & gap notes |
|---|---|---|
| Dashboard | **EXISTING** `/` | Reuse `page.tsx` + `live-overview-surface.tsx` + `MetricCardGridSkeleton`. Gap: none. |
| Activity | **PARTIAL** → PROPOSED `/activity` | Reuse `/inbox` unified call/message surface, `inbox/` components, notification feed. Gap: no standalone activity timeline or filters. |
| Performance | **PARTIAL** → PROPOSED `/performance` | Reuse `/analytics` charts and `analytics/route.ts`. Gap: no separate headline/performance view; define metrics before building. |

### AI RECEPTIONIST

| Proposed item | Existing route / status | Reuse & gap notes |
|---|---|---|
| AI Agents | **EXISTING** `/agents` + `/agents/[agentId]/*` | Reuse agent list, shared/rules/knowledge/channels pages. Gap: none. |
| Phone Numbers | **PARTIAL** → PROPOSED `/phone-numbers` | Reuse agent phone channel, setup guide, claim APIs and `phoneNumbers` data. Gap: numbers are agent-scoped today; business-wide list/assignment is new. |
| Call History | **PROPOSED new** `/calls` | Reuse call rows from `/inbox`, `/api/v1/calls`, `calls` table. Gap: no list/detail screen; PD-11. |
| Call Recordings | **PROPOSED new** `/calls/[callId]/recordings` | Reuse `/api/calls/[callId]/recording/{route,audio}` and recording storage pipeline. Gap: no playback screen. |
| Transcripts | **PROPOSED new** `/calls/[callId]/transcripts` | Reuse `transcripts` table and call detail data. Gap: no transcript viewer. |
| Transfers | **PROPOSED new** `/transfers` | Reuse `calls.transferState`, `transferFailed` alert event, analytics transfer count. Gap: no transfer list/alert screen. |

### CUSTOMERS

| Proposed item | Existing route / status | Reuse & gap notes |
|---|---|---|
| Contacts | **EXISTING** `/contacts[/[contactId]]` | Strong reuse. Gap: none. |
| Leads | **PROPOSED new** `/leads` | Reuse contacts/conversations and `/api/widget/lead`. Gap: **business decision BA-10** — distinct entity or a filtered view over contacts/conversations. |
| Conversations | **EXISTING** `/inbox` (+ `/contacts/[contactId]`) | Reuse unified inbox and `conversations.channel` (`web_chat`, `sms`, `voice`). Gap: no phone-only vs chat-only filtered surface. |

### APPOINTMENTS

| Proposed item | Existing route / status | Reuse & gap notes |
|---|---|---|
| Calendar | **PARTIAL** → PROPOSED `/calendar` | Reuse the calendar rendering and availability APIs. Gap: no standalone calendar screen. |
| Appointments | **EXISTING** `/appointments` | Strong reuse incl. booking/cancel/reschedule and no-overlap rules. Gap: none. |
| Scheduling Integrations | **PARTIAL** → PROPOSED `/settings/integrations/calendars` | Reuse `/business/integrations` and `api/calendar/{google,calcom,calendly}`. Gap: connections are not split into a calendar-only view. |

### KNOWLEDGE

| Proposed item | Existing route / status | Reuse & gap notes |
|---|---|---|
| Knowledge Base | **EXISTING** `/business/knowledge` (+ `/agents/[agentId]/knowledge`) | Strong reuse incl. uploads, sources, pgvector ingestion. Gap: none. |
| Business Information | **EXISTING** `/business` | Reuse business details, hours, services, employees. Gap: salon/spa-specific fields are **PROPOSED** (PD-09). |
| FAQs | **PROPOSED new** `/knowledge/faqs` | Reuse knowledge snippets/entries as the backing store. Gap: no FAQ-specific editor; decide whether FAQs are a view over knowledge. |

### WEBSITE CHATBOT

| Proposed item | Existing route / status | Reuse & gap notes |
|---|---|---|
| Chat Widget | **EXISTING** `/agents/[agentId]/channels/widget` | Reuse widget channel config + widgetKeys API. Gap: a business-level entry point is PROPOSED. |
| Conversations | **EXISTING** `/inbox` filtered to `web_chat` | Reuse inbox + conversation history keyed on `widgetVisitorId`. Gap: no dedicated chat-only view. |
| Installation Settings | **PARTIAL** → PROPOSED `/chatbot/install` | Reuse the embed snippet/loader docs (`/embed.js`, `packages/embed`) and widget key page. Gap: no step-by-step install screen. |

### ANALYTICS

| Proposed item | Existing route / status | Reuse & gap notes |
|---|---|---|
| Call Analytics | **PARTIAL** → PROPOSED `/analytics/calls` | Reuse `/analytics` call charts and `analytics.ts`. Gap: filtering/detail depth. |
| Usage Reports | **EXISTING** `/workspace/usage` | Strong reuse. Gap: separate subscription vs usage presentation must respect CD-12 and BA-01–BA-05. |

### BILLING

| Proposed item | Existing route / status | Reuse & gap notes |
|---|---|---|
| Subscription | **PARTIAL** → PROPOSED `/billing/subscription` | Existing `/workspace/billing` and `/workspace/subscription` — the latter is `partnerBusinessOnly` (`settings-pages.ts:40`). Gap: direct-subscription plan view; no invented prices. |
| Usage | **EXISTING** `/workspace/usage` | Strong reuse. Gap: 80%/100% threshold alerts are **PROPOSED** (PD-12). |
| Invoices | **PROPOSED new** `/billing/invoices` | Reuse Polar billing records/domain types. Gap: no invoice screen and no PDF decision yet (BA-11). |

### SETTINGS

| Proposed item | Existing route / status | Reuse & gap notes |
|---|---|---|
| Business Profile | **EXISTING** `/business` | Strong reuse. Gap: industry-specific profile (PD-09). |
| Team Members | **EXISTING** `/workspace/team` | Strong reuse. Gap: none. |
| Notifications | **EXISTING** `/account/notifications` | Strong reuse incl. `transferFailed` and other event keys. Gap: none. |
| Integrations | **EXISTING** `/business/integrations`, `/workspace/webhooks`, `/workspace/api-keys` | Reuse connections + outbound webhook/API-key management. Gap: one consolidated view is PROPOSED. |
| Security | **PROPOSED new** `/settings/security` | Reuse Better Auth configuration only as a backing service. Gap: no screen; mandatory email verification and operator MFA are **PROPOSED** (PD-03, PD-07). |

### ADMINISTRATION (all items PROPOSED — no direct-SaaS platform surface exists)

| Proposed item | Existing route / status | Reuse & gap notes |
|---|---|---|
| Platform Overview | **PROPOSED new** `/admin` | No operator platform dashboard exists. Existing partner console (`/partner`) is **GATE**. Authorization policy unresolved (BA-09). |
| Businesses | **PROPOSED new** `/admin/businesses` | Reuse `/api/v1/businesses` and partner businesses page (**GATE**) for table patterns only. Gap: no direct-platform list. |
| Users | **PROPOSED new** `/admin/users` | Reuse `/api/v1/users`, `/api/v1/team`. Gap: no platform user admin. |
| Provider Operations | **PROPOSED new** `/admin/providers` | Reuse provider adapters/config docs and health checks. Gap: no operational UI. |
| System Health | **PROPOSED new** `/admin/health` | Reuse `/api/health/live`, `/api/health/ready`, worker health + telemetry. Gap: no aggregated health screen; decide whether to expose internal details. |

**Summary of the table:** of 36 proposed items, **13 are EXISTING**, **10 are PARTIAL**, and **13 are PROPOSED new**. The largest genuine gaps are the call-detail family (History / Recordings / Transcripts / Transfers), Leads, Invoices, Security, and the entire ADMINISTRATION section — all explicitly authorized only as PROPOSED by PD-11 and BA-09/BA-10/BA-11.

---

## 6. Design-system introduction plan — premium LIGHT SaaS (PROPOSED)

**No UI implementation occurs in this milestone.** This section records *where* a later design milestone should act. The direction — white/off-white canvas, white sidebar, blue primary, teal accents, spacious cards — is a **refinement of the existing light tokens**, not a replacement stack. The current light theme already has `--background: oklch(0.97 0 0)`, `--card: oklch(1 0 0)`, `--primary: oklch(0.27 0.12 260)` (deep indigo), `--secondary: oklch(0.53 0.14 170)` (teal), `--sidebar: oklch(0.985 0 0)` (`theme.css:12-14,20-22,38`). A blue-primary/teal-accent palette would shift these token values, not introduce new CSS frameworks.

### 6.1 Exact control points (from audit §6, re-verified)

| Control point | Verified current state | Proposed change (FUTURE) |
|---|---|---|
| `apps/admin/app/theme.css:9-88` (light `:root`), `:90-165` (dark), alias map `:167-255`, radius `:240-246`, shadows `:248-251`, page-intro gradients `:572-592` | Light/dark token sets; Geist font imported at `:1-6`; `--radius: 0.6rem`; pastel intro gradients | Retune light tokens toward white/off-white + blue primary + teal accents; keep radii/shadows on tokens; re-tune `--page-intro-*` if used. Dark set remains for partner/gated surfaces until gating lands. |
| `src/app/base-providers.tsx:96` | `<ThemeProvider attribute="class" defaultTheme="system" enableSystem forcedTheme={forcedTheme} …>`; `forcedTheme` is the documented pin for single-theme pages (`:24-25`) | For a light-only CALLIVIO AI, pass `forcedTheme="light"` from the non-widget `Providers` (`providers.tsx:14-24`), mirroring the widget's existing forced-light document (`widget-document.tsx:25`). |
| `src/components/ui/surface.tsx:5` | `surfaceClassName = "overflow-hidden rounded-xl border border-border bg-card"` | Keep one card primitive; introduce spacing through existing 4px-grid utilities/tokens, not one-off `rounded-*`/color classes. |
| `src/components/ui/sidebar.tsx:26-29,168,241,413-427` (per audit) | Sidebar width constants `SIDEBAR_WIDTH = "16rem"`, mobile `18rem`, icon `3rem`; Base UI primitives | White sidebar via `--sidebar*` tokens; keep widths/collapse/tooltip behaviour; no new sidebar implementation. |
| `apps/admin/app/globals.css:3-40` | Transitional `slate-*`/`teal-*` `!important` remaps to semantic tokens | Keep during transition; rework or retire deliberately in the design milestone — never delete blindly. |
| `src/components/navigation/navigation-sidebar.tsx:70-79,115-145` | Three nav groups + drill-in menus + fixed header/footer | Regroup nav items per §5 only after IA approval; preserve capability filtering and search/bell/switcher. |
| `src/components/nav-user.tsx:60,77` | Theme toggle via `useTheme()` / `setTheme(resolvedTheme === "dark" ? "light" : "dark")` | Hide or pin the toggle if `forcedTheme="light"`; do not leave a no-op control. |
| `src/app/root-document.tsx:34` | `brandColorStyle(shown.partner?.color)` applied to `<body>` | Keep: host/partner brand override is part of the proxy chain (partner use is GATE). |
| `src/components/ui/card.tsx`, `table.tsx`, `skeleton.tsx`, `empty-state.tsx` | Shared primitives already in use | Reuse; do not fork for the redesign. |

### 6.2 Sequencing (PROPOSED, not authorized here)

1. Token pass in `theme.css` (light first; dark retained for gated surfaces).
2. Pin light theme at `providers.tsx` / `base-providers.tsx`; remove the dead toggle.
3. Card/surface spacing and table-header tuning via `surface.tsx`, `card.tsx`, `table.tsx`.
4. Sidebar restyling via `--sidebar*` tokens only; then nav regrouping per §5.
5. Retire transitional `globals.css` remaps last, with screenshot parity checks.

Each step stays within the design-system rule set in `AGENTS.md`: Geist + Lucide only, 4px spacing grid, semantic color/radius tokens, no one-off overrides, and no sparkle icons.

### 6.3 Mandatory preservation constraints

| Constraint | Existing mechanism | Requirement for any future UI change |
|---|---|---|
| Loading states | `src/components/loading-skeletons.tsx` uses shadcn `Skeleton`; `MetricCardGridSkeleton` sets `aria-busy="true"` and `HiddenTextSkeleton` for real titles (`:7,14-35`) | Every new/changed data-waiting surface gets a matching skeleton in the same change; never hand-roll `animate-pulse` blocks. |
| Empty states | `src/components/ui/empty-state.tsx:11-23` — dashed box with title, optional description, optional action | Use `EmptyState`; never hand-roll a dashed/boxed message. |
| Accessibility | `aria-busy`, `role="status"`, `sr-only` counts in nav (`nav-group.tsx:100-105`), locale-synced `<html lang>` (`base-providers.tsx:59-62`) | Preserve all of it; verify with the loading test pattern. |
| Localization | `nav` and page namespaces under `apps/admin/public/locales/{lng}/*.json`; `intlLocale()` for `sr` | Keep translation keys; do not hardcode redesigned labels. |
| Responsiveness | mobile tab bar, icon-collapsed rail, mobile sidebar width (`sidebar.tsx:27`) | Keep responsive behaviour while restyling. |

---

## 7. Explicit exclusions for this milestone

- **No UI code** — no component, route, page, layout, CSS, token, locale string, or asset was created or edited.
- **No navigation restructure** — the sidebar still uses the 8 `NavLinkId` entries in §3.2; §5 is a target map only.
- **No new dependencies, no migrations, no schema changes, no builds/tests, no Git operations.**
- **No partner/affiliate/white-label/self-hosted enablement** — those surfaces are GATE; the proposed ADMINISTRATION section has no authorization policy yet (BA-09).
- **No invented prices, allowances, SLAs, or capabilities.**

---

## 8. Confidence and verification notes

| Claim | Confidence | Evidence |
|---|---|---|
| Dashboard route set (no `/calls`, `/messages`, etc.) | High | `apps/admin/app/(dashboard)/**/page.tsx` glob; audit §6 cross-check |
| Nav has 8 link IDs and 3 groups | High | `src/components/navigation/nav-group.tsx:42-71`; `navigation-sidebar.tsx:70-79` |
| Submenu page lists and partner-only flags | High | `src/lib/settings-pages.ts:22-49` |
| Two document roots, no root layout | High | `root-document.tsx:18-45`, `widget-document.tsx:12-30`; glob |
| Theme tokens and forcedTheme mechanism | High | `app/theme.css:9-88,572-592`; `base-providers.tsx:24-25,96`; `widget-document.tsx:25` |
| Sidebar, surface, globals control points | High | `ui/sidebar.tsx:26-29`; `ui/surface.tsx:5`; `globals.css:3-40` |
| Theme toggle location | High | `src/components/nav-user.tsx:60,77` (path corrected from audit §6, which names the file without its `src/components/` prefix) |
| Skeletons / empty states / a11y patterns | High | `loading-skeletons.tsx:7,14-35`; `empty-state.tsx:11-23`; `nav-group.tsx:100-105` |
| 18 MCP tools / v1 API / billing routes backing proposed screens | High | See `CALLIVIO_TECHNICAL_ARCHITECTURE.md §13`; `app/api/v1/**` |
| Proposed screen counts (13 existing / 10 partial / 13 proposed) | High for classification; classification is this document's judgement, not a source fact | §5 tables; audit §5–§7 |

### Audit note

Audit §6's route map and redesign control points were accurate after verification, with two clarifications: (1) the "6-step onboarding" figure is a progress-dot count, not the stage count (see §2 above and the technical architecture doc §6.1); (2) the theme-toggle file is `apps/admin/src/components/nav-user.tsx`, not a `navigation/` path. No other audit claim reused in this document was contradicted by source.
