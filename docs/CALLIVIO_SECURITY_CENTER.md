# CALLIVIO AI — Security Center (PROMPT 16/60)

## Existing security architecture
Better Auth (email/password, passkeys, email OTP for recovery, 30-day DB-backed sessions, rate limits, secure cookies in production), role ranks and capabilities in `packages/domain/src/{authz,businessAccess}`, `operatorRoute` tenant binding, RLS on all tenant tables, SecretBox encryption for third-party OAuth tokens, hashed API keys, signed provider webhooks, and a background privacy-retention sweep.

## Added in Prompt 16
- `/security` Security Center with Overview, Security activity, Audit logs, Sessions and Privacy tabs (setup capability required).
- `GET /api/audit`: tenant-scoped audit explorer with search, category, actor, date, success and sort filters, pagination, and admin-only enforcement inside the transaction.
- `GET/DELETE /api/security/sessions`: server-side Better Auth session inventory. Session tokens never leave the server; revocation uses `revokeOtherSessions` so the current session stays valid.
- `GET /api/security/retention`: read-only view of the effective deployment retention policy.
- `GET/POST /api/privacy/requests`: auditable export/deletion request records. Creating a request does not export or delete anything.
- Central `recordAuditEvent` + `scrubAuditMetadata` service for new security/privacy events.
- `privacy_requests` table with RLS and role-scoped grants.

## Not claimed
No security score, fake device details, fabricated activity, MFA status, or compliance certification is displayed. TOTP MFA is not implemented; passkeys are the existing second factor.

## Known limitations
Failed-login/last-login events are not yet recorded (Better Auth hooks would need business-free storage), audit rows are append-only by convention only, and there is no general data-deletion executor.
