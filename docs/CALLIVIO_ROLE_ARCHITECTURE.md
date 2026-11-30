# CALLIVIO AI — Role Architecture (PROMPT 15/60)

## Built-in roles
`BusinessRole = "business_owner" | "business_admin" | "scheduler" | "viewer"` (`packages/domain/src/server/tenancy.ts:21`). Rank order (`packages/domain/src/authz/index.ts:18`): viewer 10, scheduler 20, business_admin 30, business_owner 40; platform_admin 50 exists for platform operations. `hasMinimumRole` is the single comparison helper.

## Authorization layers
1. **Membership** — `readTeamRole` reads the active membership; `requireBusinessMembership` accepts team membership or an authorized partner open.
2. **Capability** — `businessAccess.ts` grants `activity|setup|team|billing|api_keys|mcp` based on brand, direct/partner status and access level. Partner opens are short-lived and audited.
3. **Route wrapper** — `operatorRoute` binds the business to the session, checks all supplied ids agree, enforces capability and rechecks access inside the transaction.
4. **Service boundary** — domain functions re-check membership/role inside their transactions (e.g. `requireBusinessAdmin` for team mutations).

## Role mapping to requested templates
Owner → `business_owner`; Admin → `business_admin`; Manager → `scheduler` (operational role only); Staff/Viewer → `viewer` for read-only access. There is no distinct staff role with edit rights; `scheduler` is the closest built-in operational role and is documented rather than invented.

## Custom roles
Not implemented. Role values are free varchar in the database but the application only accepts the built-in set. Custom roles would require schema constraints, a permission catalogue and escalation safeguards; they are deferred.
