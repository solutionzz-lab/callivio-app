# CALLIVIO AI — Data Retention Policy (PROMPT 16/60)

## Existing platform retention
`CONTENT_RETENTION_ENABLED` (default on unless explicitly `"false"`) and `CONTENT_RETENTION_POLICY_JSON` define per-category day overrides for messages, transcripts, recordings and follow-ups; free plans are capped at 30 days. `runPrivacyRetentionSweep` scrubs follow-up and message bodies, deletes expired transcripts/questions, clears quoting summaries, scrubs operator deliveries, and queues recording deletion. The worker scheduler runs the sweep hourly. Stored objects have `retentionUntil`/`expiresAt`.

## Security Center view
`GET /api/security/retention` reports whether retention is enabled and which categories have a configured positive day value. Values are deployment configuration, not invented defaults. Business-configurable policies are not implemented; the UI states this.

## Not decided
Universal durations for call metadata, customer records, knowledge uploads, export files, application logs, webhook payloads, security events and audit logs require business/legal decisions. Backup retention is documented operationally (6-hourly PostgreSQL dumps, 28 copies in Dokploy) but is not exposed as a product setting.

## Safe cleanup properties
Existing sweeps are idempotent, run in tenant jobs, and avoid billing/security records. No new deletion job was added in this milestone.
