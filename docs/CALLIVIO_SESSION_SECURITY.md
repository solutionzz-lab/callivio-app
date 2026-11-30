# CALLIVIO AI — Session Security (PROMPT 16/60)

## Provider behavior
Better Auth stores sessions in PostgreSQL with a 30-day expiry and daily refresh (`apps/admin/src/lib/auth.ts:501`). Secure cookies are enabled in production. Sign-in is rate-limited, `revokeSessionsOnPasswordReset` is true, and `change-password` forces `revokeOtherSessions` even if the client asks otherwise. Passkey registration requires a verified email.

## Session Center
`GET /api/security/sessions` calls `auth.api.listSessions` server-side and returns only opaque ids, created/expiry timestamps, minimized user-agent/IP strings and a `current` flag. Tokens are never serialized to the browser. `DELETE /api/security/sessions` calls `revokeOtherSessions`, invalidating the actual server-side sessions while keeping the current one valid.

## Limitations
The current endpoint revokes other sessions for the signed-in user only; it does not enumerate or revoke another member's sessions (no explicit authorization model for that). No new-login notification is generated because login events are not currently stored. Session fixation protection and cookie flags are delegated to Better Auth configuration.
