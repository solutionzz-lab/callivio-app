# CALLIVIO AI — Privacy & Data Management (PROMPT 16/60)

## Request records
`privacy_requests` (migration `0221_privacy_requests.sql`) stores business, requesting user, kind (`export` | `delete`), status (`pending` | `processing` | `completed` | `rejected` | `canceled`), safe metadata and timestamps. Forced RLS limits reads/writes to the active business. Grants allow app/worker inserts and updates, app/readonly selects; no delete grant to the app role.

Creating a request does **not** export or delete data. The Security Center explains this and shows request status history.

## Existing exports
Per-resource CSV exports already exist for calls, contacts and analytics with tenant scope, row caps, formula-injection escaping and audit entries. There is no single "export all my data" generator.

## Deletion requests
A deletion request is a review record, not immediate erasure. Data that may need retention includes billing records, audit logs, provider-managed recordings and backups. No DSAR deletion executor exists in this milestone.

## Limitations
No verified re-authentication gate for deletion requests (Better Auth password re-entry flow would be needed), no asynchronous export bundle, no short-lived download links, and no legal-hold model. These require product/legal decisions and infrastructure work.
