# CALLIVIO AI — Billing Architecture

> Product: **CALLIVIO AI** — "Every Call. Every Opportunity."
> Operator: **100Solutionz Lab**
> Date: 2026-11-23
> Status: architecture documentation only. No source, schema, migration, configuration, Git state, or deployment change was made for this document. No credentials or secret values appear here.

## Classification legend

| Label | Meaning |
|---|---|
| **EXISTING** | Present in source at the cited `file:line`; re-verified for this document. |
| **GAP** | Needed by the brief but not present in source. |
| **PROPOSED** | Recommended design; not authorized or implemented. No final prices are invented. |
| **PRESERVE-BUT-GATE** | Code exists and works, but belongs to the partner/white-label/reseller/self-hosted business model that CALLIVIO AI excludes. Keep the code; disable or hide the surface by configuration. |

This document respects `docs/CALLIVIO_IMPLEMENTATION_DECISIONS.md`: CD-10 (direct subscription only), CD-11 (first dedicated number included; carrier forwarding external), CD-12 (two financial categories), CD-13 (no invented prices), PD-15 (possible independent metering ledger), BA-01–BA-05 and BA-11 (business approvals).

---

## 1. Two financial categories

The brief requires two **separately presented** financial categories. The current implementation has the data for both but presents them on one screen and lets Polar define the invoice layout.

| | **(A) Subscription invoice** | **(B) Usage invoice** |
|---|---|---|
| What it covers | Monthly or annual plan; the included AI minutes and other allowances; subscription status; renewal date | Additional AI usage beyond allowance; applicable telephony charges; additional phone numbers if billable; SMS and transfer charges where applicable |
| Current local record | `billing_accounts`: `plan`, `billingInterval`, `subscriptionState`, `currentPeriodStart`, `currentPeriodEnd`, `overageSpendingCapCents` — `packages/db/src/schema/index.ts:1552-1557` | `billing_usage_events` (per-event `sourceKey`, `quantity`, `billableQuantity`, `syncStatus`, `termsAtRecordTime`) — `packages/db/src/schema/index.ts:1843-1876`; `billing_usage_months` rollup — `:1878-1900` |
| Current local "invoice" artefact | `billing_transactions` rows with `amountCents`, `currency`, `invoiceUrl` — `packages/db/src/schema/index.ts:1820-1841`; the URL points at Polar's document | No local invoice document. Metered usage is sent to Polar as events and appears on Polar's own invoice; local code stores the metering ledger only |
| Provider mechanism | Polar hosted products: Starter monthly/annual, Pro monthly/annual — `docs/providers/polar.md:19-24`; checkout request → outbox → worker → Polar checkout → webhook → reconcile — `:223-235` | Polar event ingestion `POST /v1/events/ingest` — `packages/providers/src/polar/polarBilling.ts:107-109`; worker `billing.syncUsage` — `apps/worker/src/handlers.ts:815-846`; extra-numbers add-on subscription — `docs/providers/polar.md:84-128` |
| Customer presentation | Single Billing page (`apps/admin/app/(dashboard)/workspace/(level)/billing/page.tsx:1` → `apps/admin/src/components/live-plan-surface.tsx:34-36,169,175-244`): plan, spending cap, usage, and a transactions table with an invoice link | Same page; usage is a table and status block, not a separate invoice. **GAP:** no separate usage invoice document or line-item grouping for category (B) |
| Needed changes | **EXISTING** for data capture; **PROPOSED** branding/labels for CALLIVIO AI final plan names | **PROPOSED** (PD-15): either configure Polar's meter invoices to stand alone or build an independent ledger document; **GAP**: local PDF/invoice generation does not exist (BA-11) |

### 1.1 What belongs on each category (mapping rule)

| Charge / quantity | Category (A) Subscription invoice | Category (B) Usage invoice | Basis / status |
|---|---|---|---|
| Recurring plan fee (monthly or annual) | Yes | No | `billingPlanCatalog` charge fields — `packages/shared/src/billing.ts:363-365,381-383`; Polar product IDs — `docs/providers/polar.md:21-24` |
| Included AI voice minutes | Yes — as an allowance, not a charge | No, until exceeded | `voiceSecondsIncluded` — `packages/shared/src/billing.ts:367,385` |
| Included alert SMS segments, outbound attempts, website chats | Yes — as allowances | No, until exceeded | `alertSmsSegmentsIncluded`, `outboundCallAttemptsIncluded`, `chatAiTokensIncluded` — `packages/shared/src/billing.ts:368-370,386-388` |
| Voice overage minutes | No | Yes — `billing.voice_minutes` | `getPolarMeteredUsagePayload` seconds ÷ 60 — `packages/shared/src/billing.ts:611-615`; worker — `apps/worker/src/handlers.ts:311-325` |
| Alert SMS segments | No | Yes — `billing.alert_sms_segments` | Meter name and mapping — `packages/shared/src/billing.ts:240,616-620`; rate 2¢/segment on Starter and Pro — `:375,393` |
| Outbound call attempts | No | Yes — `billing.outbound_call_attempts` | Meter name and mapping — `packages/shared/src/billing.ts:241,621-625`; rate 2¢/attempt on Starter and Pro — `:376,394` |
| Additional phone numbers, if billable | No — first included number is part of the plan (§3) | Yes — `billing.extra_numbers` on a separate monthly add-on subscription | `extraNumbersProductId` — `packages/shared/src/billing.ts:318-321`; monthly charges — `apps/worker/src/handlers.ts:1064-1085`; `docs/providers/polar.md:84-128` |
| Carrier forwarding charges on the customer's own existing number | **External to CALLIVIO** (CD-11) | **External to CALLIVIO**; do not add a line item without BA-05 | CD-11 — `docs/CALLIVIO_IMPLEMENTATION_DECISIONS.md:27` |
| Actual carrier cost of calls/SMS (Twilio/Telnyx) | No | Not currently a customer charge; recorded as cost for unit economics only | `providerCostUsd` on calls/messages/notifications — `packages/domain/src/server/voice.ts:446`, `notifications.ts:484`, `sms.ts:511-512`; rollup — `packages/domain/src/server/unitEconomics.ts:104-121`. Pass-through is **BA-05**, unresolved |
| AI SMS segments / website chat tokens | Not charged by current catalog | Defined meter names but **not sent** to Polar: `billing.syncUsage` only accepts `voice_seconds`, `alert_sms_segments`, `outbound_call_attempts` — `apps/worker/src/handlers.ts:311-313`. Chat overage rate is hard-coded to 0 — `packages/shared/src/billing.ts:122-123`. **PROPOSED** only | — |

There is therefore **no EXISTING separate usage invoice**. Category (B) exists as a metering ledger plus Polar metered events; the separate document/line-item grouping is a **PROPOSED** change pending BA-04 and PD-15.

---

## 2. Existing plan catalog and allowances — CURRENT/legacy, not final CALLIVIO prices

All numbers below are copied from `packages/shared/src/billing.ts:323-414` and `docs/providers/polar.md:19-24`. They are the **current configuration of the inherited codebase**. They are not CALLIVIO AI's final prices or allowances; final values require BA-01/BA-02 approval (CD-13). Amounts are US cents unless stated.

### 2.1 Direct cloud plans

| Plan slug | Paid | Monthly | Annual | Included voice (s) | Included alert SMS | Included outbound attempts | Included chats | Included numbers | Voice overage / min | Alert SMS overage / segment | Outbound overage / attempt |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `self_host` | No | 0 | n/a | unlimited (`null`) | `null` | `null` | `null` | `null` | `null` | `null` | `null` |
| `free_cloud` | No | 0 | n/a | 1,800 | 10 | **2** | 5 | 0 | none | none | none |
| `starter` | Yes | 3,000 ($30) | 28,800 ($288) | 9,000 | 50 | 20 | 50 | 1 | 20¢ | 2¢ | 2¢ |
| `pro` | Yes | 10,000 ($100) | 96,000 ($960) | 30,000 | 200 | 100 | 200 | 1 | 18¢ | 2¢ | 2¢ |
| `enterprise` | Yes | `null` (managed) | `null` | `null` | `null` | `null` | `null` | 1 | `null` | `null` | `null` |

Sources: `packages/shared/src/billing.ts:324-414`; annual effective monthly charges are `$24` and `$80` (`:365,383`); knowledge storage limits `:348,366,384`; `enterprise` bills no fixed price but still includes one number and permits extra numbers at the Starter/Pro rate — `:407-413`.

**Correction to the audit:** `docs/CALLIVIO_REPOSITORY_AUDIT.md:261` summarises Free as "1,800 s voice, 10 SMS, 5 chats" and omits the **2 included outbound call attempts** at `packages/shared/src/billing.ts:351`. The audit also omits the 2¢/segment and 2¢/attempt overage rates at `:375-376,393-394`. This document follows source.

### 2.2 Voice billing exemptions (EXISTING)

- `MIN_BILLABLE_VOICE_DURATION_SECONDS = 10` — `packages/shared/src/billing.ts:705`.
- `nonBillableCallDispositions = ["spam_ended"]` — `:707-708`.
- `billableVoiceSeconds(durationSeconds, disposition, measuredSeconds)` returns 0 for short calls/spam and uses the shorter of provider-reported and measured duration — `:714-725`.
- Unit tests: `packages/shared/src/billing.test.ts:184-232`.

### 2.3 Additional numbers (EXISTING prices; carrier cost, no markup)

From `packages/shared/src/billing.ts:272-279` and `docs/providers/polar.md:92-100`:

| Country | Local | Mobile | Toll-free |
|---|---|---|---|
| US, CA | $1.15 | — | $2.15 |
| PR | $3.25 | — | — |
| GB | $1.15 | $2.50 | $2.70 |
| AU | $3.00 | $8.25 | $20.00 |
| NZ | $3.15 | — | $40.00 |

Only the kinds returned by search are sold (`soldNumberKind`, `:285-294`): mobile in GB/AU, local in NZ. These are the **host's carrier cost passed through at no markup**, not a CALLIVIO margin decision (BA-05).

### 2.4 Partner tiers and self-hosted pricing — PRESERVE-BUT-GATE

These catalogs are included only to describe code that must be gated, not offered. `partnerTierCatalog` is at `packages/shared/src/billing.ts:469-521` (monthly $49/$199/$499, annual $468/$1,908/$4,788, pools and included numbers). Self-hosted support catalogs live in `packages/shared/src/selfHostedSupport.ts`, documented at `docs/providers/polar.md:47-67`. Stripe Connect packages and pool overage are in `packages/providers/src/stripe/stripeConnect.ts:5-10,106-120,409-487`. All of this is **PRESERVE-BUT-GATE** per CD-10 and PD-08; none of it is part of the CALLIVIO AI offer.

---

## 3. Dedicated number and forwarding decision (CD-11)

| Element | Current implementation | Category |
|---|---|---|
| First dedicated destination number for an existing-number forwarding setup | Starter, Pro and Enterprise each include **one** business number (`includedBusinessNumbers: 1` — `packages/shared/src/billing.ts:371,389,408`); the entitlement exposes this as `includedNumbers` — `:75,130`; Free includes 0 — `:353` | **(A) Subscription** — included, not a separate charge |
| Additional numbers | Sold through the monthly extra-numbers add-on when `POLAR_EXTRA_NUMBERS_PRODUCT_ID` is set; billed at carrier cost (§2.3); each number's oldest sibling is the included one — `docs/providers/polar.md:84-128`, `apps/worker/src/handlers.ts:1064-1085` | **(B) Usage**, on a dedicated add-on subscription |
| Customer's existing-number carrier forwarding charge | Paid by the customer to their own carrier. No CALLIVIO line item exists | **External** (CD-11 — `docs/CALLIVIO_IMPLEMENTATION_DECISIONS.md:27`). Any future pass-through needs BA-05 |
| Out-of-minutes forwarding to the owner/transfer number | Uses no AI minutes and creates no call record — `docs/CALLIVIO_REPOSITORY_AUDIT.md:224` (SIP failure path); transfer attempts themselves are metered as `outbound_call_attempts` when they occur | **(B) Usage** for the attempt; no separate "forwarding" charge today |

This decision requires **no code change** (CD-11). It must be reflected in customer-facing copy and in any future invoice grouping (BA-04).

---

## 4. Metering pipeline: call seconds → `billing_usage_events` → Polar events

### 4.1 Pipeline steps (all EXISTING unless marked)

| # | Step | Evidence | Notes |
|---|---|---|---|
| 1 | Call starts; a voice reservation is written with `sourceKey = voice:<callId>` | `packages/domain/src/server/usage.ts:500-571`, `:583`; `reserveUsageInTransaction` | 5-minute reservation slice with top-ups and a 30-minute cap — `docs/CALLIVIO_REPOSITORY_AUDIT.md:244`; period usage lock at `:503` |
| 2 | Reservation grows while the call runs | `extendPhoneReservationInTransaction` — `usage.ts:582-610` | Browser calls reserve their whole length up front (`:589-590`) |
| 3 | Call ends; the event is corrected to final billable seconds | `correctUsageInTransaction` — `usage.ts:612-664`; `billableVoiceSeconds` — `packages/shared/src/billing.ts:720-725` | `is_final = true`; `sync_status` becomes `pending` for Starter/Pro (`:635`) |
| 4 | Other usage kinds are recorded | `alert_sms:<notificationId>`, `alert_sms:<operatorDeliveryId>` — `packages/domain/src/server/notifications.ts:480,844`; outbound attempts and chat reservations via `reserveUsageInTransaction` — `usage.ts:533` | Usage kinds enumerated at `packages/shared/src/billing.ts:35-42` |
| 5 | A `billing.syncUsage` outbox message is written in the same transaction | `enqueueUsageSyncInTransaction` — `usage.ts:666-679`; `dedupeKey = billing-usage:<usageEventId>:sync:<quantity>` — `:676` | Transactional outbox: `packages/db/src/outbox.ts:27-47` |
| 6 | Worker sends event to Polar | `syncPolarUsage` — `apps/worker/src/handlers.ts:299-339`; `PolarBillingProvider.recordUsage` — `packages/providers/src/polar/polarBilling.ts:107-109` | `external_customer_id = billingKey`, `external_id = sourceKey`, metadata `{quantity, businessId, usageKind}` |
| 7 | Quantity mapping | `getPolarMeteredUsagePayload` — `packages/shared/src/billing.ts:606-637` | `voice_seconds → billing.voice_minutes` with `quantity / 60`; alert SMS and outbound attempts pass through unchanged; `billableQuantity` wins when present, including zero — `apps/worker/src/handlers.ts:314` |
| 8 | Local status marked synced | `markBillingUsageSynced` — `apps/worker/src/handlers.ts:337` | `sync_status` models `pending`/`skipped`/`synced` (plus a legacy `succeeded` read) — `:308`, `docs/providers/polar.md:245-253` |

Monthly rollups and allowance checks are written by `refreshUsageMonth` (`usage.ts:321-329,661`); the billing page reads them with `is_final` completeness — `apps/admin/app/api/billing/route.ts:14-31`.

### 4.2 Idempotency and retry behaviour (EXISTING)

| Mechanism | Implementation | Evidence |
|---|---|---|
| Event dedupe in Postgres | Unique index `(business_id, source_key)` on `billing_usage_events` | `packages/db/src/schema/index.ts:1875` |
| Polar dedupe | `external_id` equals the local `source_key`, so re-ingestion is a no-op at Polar | `packages/providers/src/polar/polarBilling.ts:108`; `apps/worker/src/handlers.ts:322` |
| Outbox dedupe | `dedupeKey` plus unique index; `SKIP LOCKED` claiming and DLQ | `packages/db/src/schema/index.ts:2134,2147`; `packages/db/src/outbox.ts:10-14,66-137` |
| Webhook dedupe | Polar `webhook-id` header is the provider event ID; `provider_events` unique `(provider, provider_event_id)`; `onConflictDoNothing`; outbox key `provider-event:<id>:billing` | `apps/admin/app/api/webhooks/polar/route.ts:73,122-124`; `packages/db/src/schema/index.ts:2119`; tests `apps/admin/app/api/webhooks/polar/route.test.ts:43,166` |
| Checkout dedupe | Idempotency key `billing-checkout:<requestId>` and `extra-numbers-checkout:<requestId>` | `apps/worker/src/handlers.ts:882,940` |
| Extra-number month dedupe | `extra-number:<chargeId>:<month>`, `partner-number:<chargeId>:<month>` | `apps/worker/src/handlers.test.ts:1191,1227`; `docs/providers/polar.md:120` |
| Pool overage dedupe | `partner-pool:<usageEventId>` | `apps/worker/src/handlers.ts:282`; `docs/providers/polar.md:141` |
| Retry budget | `billing.syncUsage` uses **12 attempts**, exponential backoff starting at **5 seconds**; other jobs default to 5 attempts / 1 second | `packages/jobs/src/index.ts:51-56,77-84`; test `packages/jobs/src/index.test.ts:111-114`; operational note `docs/providers/polar.md:251` |
| Outage behaviour | Transient Polar failures defer within a provider retry window before consuming queue attempts; every half (Stripe, Polar) is attempted independently | `apps/worker/src/handlers.ts:819-845`, `:834-842` |
| Failure observability | `ops.billing.usage_sync_failed` emitted from the real handler; **no durable `failed` status** and no recovery event (deliberately not fabricated) | `apps/worker/src/handlers.ts:243-259,326-335`; `apps/worker/src/handlers.test.ts:1441,1730-1758` |

**GAP / PROPOSED:** a durable `failed`/`succeeded` state, recovery event, and operator replay UI would be needed for a production-grade usage-invoice audit trail; current recovery is manual requeue after inspecting `sync_status` and logs (`docs/providers/polar.md:239-255`).

### 4.3 80% / 100% notifications — EXISTING only in partner scope

| Capability | Status | Evidence |
|---|---|---|
| Alerts at 80% and 100% of a **partner pool** (minutes, chats) and of the overage cap | **EXISTING** | `packages/domain/src/server/partnerPoolAlerts.ts:10-16,36-37,79-92,132-162`; `partner_usage_months.alertsSent` — `packages/db/src/schema/index.ts:1671-1672`; tests `packages/domain/src/server/partnerPool.integration.test.ts:441,494,673` |
| Alerts at 80% and 100% of a **partner-package business's** allowance (minutes, chats) | **EXISTING** | `packages/domain/src/server/businessAllowanceAlerts.ts:11-19,35-36,64-76,134-183`; `billing_usage_months.alertsSent` — `packages/db/src/schema/index.ts:1894-1895`; tests `packages/domain/src/server/businessOverageStripe.integration.test.ts:282-324` |
| Alerts at 80% and 100% for a **direct Starter/Pro business** on its Polar plan | **GAP → PROPOSED (PD-12)** | `queueBusinessAllowanceAlertsInTransaction` returns early unless `entitlement.source === "package"` — `businessAllowanceAlerts.ts:134-136`. `docs/providers/polar.md:273` lists only partner-pool validation. Decision register PD-12 — `docs/CALLIVIO_IMPLEMENTATION_DECISIONS.md:53` |

For CALLIVIO AI (direct subscription only), the partner-scoped alert code is **PRESERVE-BUT-GATE**; the direct-plan equivalent is **PROPOSED** and needs business approval of thresholds and channels.

### 4.4 Telephony charges in the usage category

- Carrier cost is captured (`providerCostUsd`) on calls, SMS and notifications for **unit economics**, not for customer billing — `packages/domain/src/server/voice.ts:446`, `notifications.ts:484`, `sms.ts:511-512`; `packages/domain/src/server/unitEconomics.ts:104-121`.
- Additional numbers are the only carrier cost currently passed through to the customer, at cost, via Polar meter events — `packages/shared/src/billing.ts:264-279`, `docs/providers/polar.md:86-90`.
- Alert SMS and outbound attempt **customer** charges are flat catalog rates (2¢ each on Starter/Pro), not the carrier's actual cost.
- Transfer attempts are billed as `outbound_call_attempts`; there is no separate "transfer" line item.
- Whether to pass through actual telephony cost is **BA-05**, unresolved. Do not add line items before that approval.

---

## 5. Mermaid diagram I — subscription and usage billing flow

```mermaid
flowchart TB
  subgraph Actors
    OP[Operator / business admin]
    CU[Customer via Polar hosted page]
  end

  subgraph Admin["apps/admin — request + webhook edge"]
    API["/api/billing/checkout, /portal, /cancel, /extra-numbers/checkout<br/>apps/admin/app/api/billing/**"]
    WEB["/api/webhooks/polar<br/>route.ts:61-129<br/>Standard Webhooks signature + webhook-id"]
  end

  subgraph Store["PostgreSQL — RLS + transactional outbox"]
    BR[billing_checkout_requests]
    PE[(provider_events<br/>provider + provider_event_id unique)]
    BA[(billing_accounts<br/>plan, state, period end<br/>schema:1552-1556)]
    BT[(billing_transactions<br/>invoiceUrl from Polar<br/>schema:1820-1841)]
    UE[(billing_usage_events<br/>source_key unique<br/>schema:1843-1876)]
    UM[(billing_usage_months<br/>rollup + alertsSent<br/>schema:1878-1900)]
    OB[outbox_messages<br/>dedupe_key]
  end

  subgraph Worker["apps/worker"]
    W1[billing.createCheckout<br/>handlers.ts:859-916]
    W2[billing.reconcile<br/>handlers.ts:847-852]
    W3[billing.syncUsage<br/>12 attempts / 5s backoff<br/>handlers.ts:815-846]
    W4[billing.chargeExtraNumbers<br/>hourly scheduler.ts:50]
  end

  subgraph Call["Voice / chat runtime"]
    CALL[GPT-Live call ends<br/>seconds + disposition]
    RES[reserveUsageInTransaction / correctUsageInTransaction<br/>usage.ts:500-664]
    ALERT[PRESERVE-BUT-GATE: partner pool / package 80-100% alerts<br/>partnerPoolAlerts.ts, businessAllowanceAlerts.ts]
    DIRECT[PROPOSED: direct-plan 80-100% alert<br/>PD-12 — not implemented]
  end

  POLAR[Polar hosted billing<br/>plans + meters + events]
  INV_A["(A) Subscription invoice<br/>plan fee, allowances, status, renewal"]
  INV_B["(B) Usage invoice — PROPOSED separate document<br/>today: Polar metered events + local ledger"]

  OP --> API --> BR --> OB --> W1 --> CU
  CU -->|checkout + subscription events| WEB --> PE --> OB --> W2 --> BA
  W2 --> BT --> INV_A
  BA --> INV_A

  CALL --> RES --> UE --> UM
  UE --> OB --> W3 -->|external_id = source_key<br/>events:write| POLAR
  OB --> W4 -->|billing.extra_numbers| POLAR
  POLAR --> INV_B
  UM -.-> ALERT
  UM -.-> DIRECT

  classDef proposed fill:#fff7ed,stroke:#f97316,stroke-dasharray:4 3;
  class INV_B,DIRECT proposed;
```

---

## 6. Decisions requiring business approval

No final CALLIVIO prices or allowances are asserted in this document. The following are inherited from the decision register and remain open:

| ID | Decision | Why it blocks | Options in the register |
|---|---|---|---|
| **BA-01** | Final plan names, prices, billing intervals | Legacy Starter/Pro values are not CALLIVIO-final | Keep legacy temporarily / define new catalog |
| **BA-02** | Included minutes, SMS, chats and numbers per plan | Drives allowance checks, overage thresholds and invoice copy | Legacy allowances / new allowances |
| **BA-03** | Extra-minute charging behaviour | The brief reserves this decision. Current code has allowance-based overage and a spend cap, but the intended customer behaviour is unapproved | Block / overage / prepaid top-up — `docs/CALLIVIO_IMPLEMENTATION_DECISIONS.md:68` |
| **BA-04** | Separate usage **document** vs grouped line items on one invoice | Determines whether PD-15 ledger work is required | Separate document / combined statement — `:69` |
| **BA-05** | Which telephony charges are passed through vs absorbed | Extra numbers, SMS, transfers, carrier forwarding | Pass-through / absorbed / hybrid — `:70` |
| **BA-11** | Downloadable PDFs and branding for subscription/usage invoices | No local PDF/invoice generation exists | Yes / no — `:76` |
| **PD-12** | Direct-plan 80%/100% notification thresholds and channels | Partner alerts are EXISTING; direct-plan alerts are not | Business approval of thresholds/channels — `:53` |
| **PD-15** | Independent metering ledger if Polar alone cannot produce separate presentation | Influences data model and customer communication | Billing architecture review — `:56` |

---

## 7. Verification notes and corrections to the audit

Sources re-read for this document: `docs/CALLIVIO_REPOSITORY_AUDIT.md`, `docs/providers/polar.md`, `docs/CALLIVIO_IMPLEMENTATION_DECISIONS.md`, `packages/shared/src/billing.ts`, `packages/providers/src/{polar,stripe}/**`, `apps/admin/app/api/billing/**`, `apps/admin/app/api/partner/billing/**`, `apps/admin/app/api/webhooks/polar/route.ts`, `apps/worker/src/handlers.ts`, `apps/worker/src/scheduler.ts`, `packages/db/src/schema/index.ts`, `packages/jobs/src/index.ts`, `packages/domain/src/server/{usage,businessAllowanceAlerts,partnerPoolAlerts,unitEconomics}.ts`.

Corrections / refinements to `docs/CALLIVIO_REPOSITORY_AUDIT.md`:

1. **§12 Free plan allowance:** audit omits the **2 included outbound call attempts** (`packages/shared/src/billing.ts:351`).
2. **§12 overage rates:** audit names only voice overage; source also defines 2¢/alert SMS segment and 2¢/outbound attempt on Starter and Pro (`packages/shared/src/billing.ts:375-376,393-394`).
3. **§12 "Enterprise managed":** source gives no fixed price or usage rates but does include one number and permits extra numbers (`packages/shared/src/billing.ts:396-414`).
4. **§12 and `docs/providers/polar.md:150-164`:** only three usage kinds reach Polar (`voice_seconds`, `alert_sms_segments`, `outbound_call_attempts`). `billing.ai_sms_segments` and `billing.chat_ai_tokens` are declared meter names (`packages/shared/src/billing.ts:238-255,606-637`) but are not sent by `billing.syncUsage` (`apps/worker/src/handlers.ts:311-313`); website chat overage is deliberately zero (`:122-123`).
5. **80%/100% notification:** EXISTING for partner pools and partner-package businesses; **not** for direct Starter/Pro subscriptions. The audit's phrase "capability" needs that scope qualification.
6. **"12 retries":** the implementation is **12 total attempts** with 5-second exponential backoff (`packages/jobs/src/index.ts:83`), not 12 retries after the first attempt. `sync_status` has no durable failed state (`apps/worker/src/handlers.ts:327-333`).

No claim in this document about a working separate usage invoice, direct-plan threshold alert, telephony pass-through, or local PDF generation is made: those are GAP/PROPOSED.
