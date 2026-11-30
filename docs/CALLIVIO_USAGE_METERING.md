# CALLIVIO AI — Usage Metering (PROMPT 12/60)

## Existing ledger
`billingUsageEvents` stores one row per `(businessId, sourceKey)`, with `periodKey` (`YYYY-MM`), `usageKind`, measured `quantity`, `billableQuantity`, the plan/terms at record time, pool/business overage fields, `isFinal`, and sync status. `billingUsageMonths` holds a per-period rollup with voice seconds, alert SMS segments, outbound attempts, knowledge bytes and blocked flags. Unique keys and period locks make recording idempotent.

`reserveUsageInTransaction` (`packages/domain/src/server/usage.ts:500`) locks the business's period row, deduplicates by `sourceKey`, reserves against allowance/cap/pool, and writes the event and rollup in one transaction. Voice finalization uses `billableVoiceSeconds` after a verified terminal call event; repeated call status webhooks cannot create a second event. `correctUsageInTransaction` handles later corrections; `enqueueUsageSyncInTransaction` reports to Polar (and Stripe Connect for partner pools) asynchronously.

## Presented usage
`/api/billing` exposes current-period `usageStatus` and measured meters; `/api/usage` exposes allowance usage. The Usage page shows voice minutes, outbound attempts, SMS segments and knowledge storage with allowance and reset date. Prompt 12 adds section navigation to that page but does not recalculate billing synchronously in the dashboard.

## Rules preserved
Subscription and usage remain separate (CD-12). Extra-minute charging is not configured or charged (CD-13, BA-03); measured usage above the allowance is reported as measured, not as an invented invoice. No per-minute rate is hardcoded into the UI.

## Limitations
No historical usage charts/date filters yet, no usage-invoice document (BA-04), no per-receptionist usage breakdown, and no provider discrepancy report beyond stored sync status.
