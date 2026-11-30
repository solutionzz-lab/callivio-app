# CALLIVIO AI — Team Management (PROMPT 15/60)

## Existing architecture reused
Better Auth users/sessions, `businessMemberships`, `businessInvitations` (hashed single-use tokens with 7-day expiry), role ranks in `packages/domain/src/authz`, capability sets in `businessAccess.ts`, `operatorRoute`, and the `app.list_business_members` security-definer resolver (RLS hides other users' rows). No new user store or auth system was created.

## Added in Prompt 15
- `/team` Team Management section with Overview, Members, Invitations, Roles & Permissions and Activity History tabs. It reuses the existing `/api/team` APIs; the original `/workspace/team` page remains unchanged.
- `GET /api/team` now accepts `search`, `role`, `status`, `sort`, `limit`, `offset` and returns `summary` counts plus pagination. Filtering and sorting happen on the server over the tenant-scoped resolver results.
- `PATCH /api/team` for admin-led role changes through the existing `updateMemberRoleInTransaction`, which blocks owner assignment and final-owner demotion.
- `POST /api/team/invitations/[invitationId]/resend` rotates the token, extends expiry, queues a fresh provider email and records an audit event.
- `GET /api/team/activity` exposes team audit events to admins.
- Dashboard invite, remove, revoke, resend, role-change and acceptance mutations now write `auditLogs` entries without tokens or secrets.

## Data shown
Only real memberships and invitations. Overview counts come from the same rows; no synthetic members or activity.

## Known limitations
Custom roles, owner transfer, seat limits and explicit session revocation on removal are not implemented; see the role and membership security docs.
