# CALLIVIO AI — Sensitive Data Protection (PROMPT 16/60)

## Credentials and tokens
Secrets live in environment variables, never in the repository (`.env.example` holds placeholders). API keys are stored as hashes; Better Auth hashes OTPs; provider OAuth tokens and webhook secrets use SecretBox. Audit metadata is scrubbed by `scrubAuditMetadata`, and `SecretReveal` shows one-time values with `ph-no-capture`.

## Customer data
Recordings are served only through authenticated, tenant-scoped routes with short-lived, private responses; transcripts are scoped by call and business. Communication-log bodies require an admin role. Aggregated analytics endpoints return counts only, never PII. CSV exports neutralize spreadsheet formulas and exclude transcripts/recordings.

## Logs and errors
Provider libraries redact credentials; no full request bodies are logged for sensitive endpoints by the new code. Webhook routes return generic safe errors. Stack traces are not exposed to customers by these surfaces.

## Tenant boundaries
RLS, `operatorRoute`, security-definer resolvers and session-bound business ids are used consistently. No new endpoint trusts a client-supplied business, actor or role.

## Limitations
No uniform request-body logging policy, no automated secret scanning, no database-level audit immutability, and no per-field encryption for customer PII. These remain security backlog items rather than claimed controls.
