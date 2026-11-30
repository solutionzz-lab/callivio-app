# CALLIVIO AI — Team Audit Logging (PROMPT 15/60)

## Events
`team.invitation_created`, `team.invitation_resent`, `team.invitation_accepted`, `team.invitation_revoked`, `team.member_role_changed`, `team.member_removed`. Entries are written inside the tenant transaction with `businessId`, `actorUserId`, `entityType`, `entityId` and a small payload (role only, where relevant).

No invitation token, raw email body, password or provider secret is stored in the payload. The resend audit specifically records only the invitation id and role.

## Access
`GET /api/team/activity` requires `requireBusinessAdmin` inside `getTeamActivity` and filters on the session business; RLS is a second boundary. The Activity History tab only renders for admins/owners.

## Retention
`auditLogs` follows existing tenant retention rules. No separate team-audit retention policy was added.

## Limitations
Partner console team operations use their own partner-side audit paths and are not merged into this business-level view. Ownership transfer is not implemented, so no transfer audit event exists.
