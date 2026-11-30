# CALLIVIO AI — Subscription Entitlements (PROMPT 12/60)

## Central evaluation
`loadBillingContext` and `loadEntitlement` (`packages/domain/src/server/entitlement.ts`) derive the plan actually in force from `billingAccounts`, partner access and managed-billing rules. The `/api/billing` response exposes `effectivePlan` and `entitlement` to the UI, but every mutation re-checks entitlement server-side.

## Server-enforced controls
- Voice/web voice/chat reservations check allowance and caps in `reserveUsageInTransaction` and the wrapper functions in `billing.ts`.
- Included agent count is enforced in `agents.ts`; number entitlement in `phoneNumbers.ts` and `numberTrials.ts`.
- Knowledge storage and content retention follow plan configuration.
- Staff-first transfer and extra-number checkout have their own plan/provider checks.
- SQL `app.has_live_entitlement` backs number-claim functions.

## UI consistency
Plan cards, past-due banners and the Subscription page use the same server values. No frontend state can activate a plan, allow a checkout, or raise a usage cap. The Billing section nav is display-only and capability-gated by existing route rules.

## Grace and suspension
No new grace period or suspension policy was invented. Expired or cancelled subscriptions retain appropriate access to billing information and historical business records; only configured feature limits apply. Past-due behavior follows the existing provider-confirmed state and configured display.
