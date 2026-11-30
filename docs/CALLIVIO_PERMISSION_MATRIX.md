# CALLIVIO AI — Permission Matrix (PROMPT 15/60)

This matrix records **verified server enforcement**, not UI visibility. Capability requirements apply in addition to the minimum role where noted.

| Operation | Minimum role | Additional requirement |
|---|---|---|
| View business dashboard and activity data | any active member | `activity` capability |
| View team directory | any active member | `team` capability |
| Invite / remove members / change roles | `business_admin` | `team` capability |
| Remove or demote the final owner | blocked for everyone | domain guard `final_owner` |
| View/modify business setup (services, hours, integrations) | `scheduler` for most writes; viewer read-only | `setup` capability |
| Manage billing and payment methods | `business_admin` | `billing` capability, configured provider, non-managed account |
| Manage API keys / webhooks / MCP | `business_admin` | `api_keys` / `mcp` capability |
| Manage AI agent configuration | `business_admin` for sensitive changes | `setup` capability |
| Provision or release phone numbers | `business_admin` | verified entitlement |
| Export calls / contacts / analytics | operator role per route | tenant-scoped filter, audit entry |

## Role ranks
viewer 10 < scheduler 20 < business_admin 30 < business_owner 40 < platform_admin 50.

## Notes
- Frontend `useBusinessCan` and nav filtering mirror these rules but are not an authorization boundary.
- `operatorRoute` rejects mismatched or client-only business ids; RLS is the second boundary.
- No custom roles and no owner-transfer endpoint exist; a normal member cannot grant themselves owner-level access.
- Granular strings such as `contacts.export` are not a separate permission table; the closest enforced primitives are role, capability and route-level checks.
