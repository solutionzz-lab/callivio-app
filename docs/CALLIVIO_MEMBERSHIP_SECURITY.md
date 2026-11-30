# CALLIVIO AI — Membership Security (PROMPT 15/60)

## Tenant isolation
Membership and invitation rows are tenant-scoped with forced RLS. `operatorRoute` derives the business from the authenticated session; client-supplied ids must match. The app role cannot read other users' rows, so team listing uses a security-definer resolver. The resend, role-change and activity routes filter on both invitation/membership id and the session business.

## Privilege escalation
Role changes are `business_admin`-only and pass through `updateMemberRoleInTransaction`, which rejects `business_owner` as an assignable role and refuses to demote the final active owner. The dashboard role select offers only `viewer`, `scheduler` and `business_admin`. API invitations likewise exclude owner. Protected ownership handover is not exposed as a normal role change.

## Session behavior
Better Auth sessions are database-backed and expire in 30 days. Password reset and password change revoke other sessions. Membership removal and role changes do **not** explicitly revoke sessions in this milestone; every protected request re-checks membership and capability through `operatorRoute`, so a stale session cannot access a removed business or elevated capability. Explicit session revocation remains a future improvement.

## Audit and PII
Team operations write `auditLogs` with actor, target and safe metadata only. Invitation tokens, passwords and secrets are never logged. Audit history is admin-only via `/api/team/activity`.

## Billing
No seat-based pricing or per-member subscription was introduced. One subscription belongs to one business; team members are memberships of that business. If a verified member limit exists in configuration it is enforced elsewhere; no limit is invented here.
