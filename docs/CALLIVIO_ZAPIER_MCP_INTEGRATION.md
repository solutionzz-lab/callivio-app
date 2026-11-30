# CALLIVIO AI — Zapier & MCP Integration (PROMPT 17/60)

## Zapier
`integrations/zapier/` is outside the pnpm workspace with its own package-lock and tests. It authenticates with a CALLIVIO API key and uses only the v1 HTTP API. Triggers/searches/creates map to registry operations. Webhook signature helpers protect subscription calls. The app is not publicly listed, so the existing card uses a private invite link. No new Zapier UI or connector was added.

## MCP
Streamable HTTP endpoint `/api/mcp` with Better Auth OAuth 2.1: dynamic client registration, CIMD, consent, hashed/prefixed access and refresh tokens, rotation replay detection and RFC 7009 revocation. Grants are scoped to a business, listed and revoked at `/workspace/api-keys`; role loss revokes grants. MCP tools use domain services with tenant transactions — no unrestricted data access.

## Hub behavior
The Integrations Hub links to the existing Zapier setup entry and MCP grant management. It does not claim a live probe for either.
