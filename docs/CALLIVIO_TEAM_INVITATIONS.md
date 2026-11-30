# CALLIVIO AI — Team Invitations (PROMPT 15/60)

## Existing flow preserved
`inviteMember` (`tenancy.ts:549`) normalizes one email, requires `requireBusinessAdmin`, refuses partner-team addresses and calls `insertInvitationInTransaction`. That function generates 32 random bytes base64url, stores only a SHA-256 hex hash, expires after 7 days and queues `email.send` with the provider under the business brand. No raw token is stored in the database.

`acceptInvitation` resolves the business from the hash, locks the team row, requires a pending unexpired invitation, checks that the session email is **verified and exactly matches**, then performs a conditional single-use update. It never activates membership before acceptance. Partner invitations and ownership handover have separate guarded paths.

`revokeInvitation` changes pending → revoked; removing a member also revokes invitations they sent or received.

## Added in Prompt 15
`resendInvitation` rotates the token hash and expiry for a pending unexpired invitation and queues a new email with a fresh dedupe key. The old link stops working. No token is written to logs, analytics or audit rows.

Audit events are written for invitation created, resent, accepted and revoked, plus role change and member removal.

## Limitations
No expiry cleanup job (expired rows remain `pending` but are filtered by resolver/preview), no accept-side rate limit, and no delivery-status claim beyond provider acceptance of the queued email. Resend is limited to pending unexpired invitations.
