# CALLIVIO AI — Audit Logging (PROMPT 16/60)

## Existing store
`audit_logs` (`packages/db/src/schema/index.ts:2094`) with business id, actor user id, event type, entity type/id and payload. Tenant RLS requires `business_id = app.current_business_id()` plus membership or worker/system actor. Indexes on `(business_id, created_at)` and `(entity_type, entity_id)`.

## Producers
Existing writes cover team, CRM, appointments, API keys, webhooks, OAuth grants, exports, billing, partner opens and business lifecycle. This milestone adds `security.session` and `privacy.*` events through the new central service.

## Central service
`recordAuditEvent` (`packages/domain/src/server/audit.ts`) takes actor identity from the server transaction context, re-checks membership, and scrubs metadata keys matching password/token/secret/authorization/cookie/api-key/credential/card/cvv/signature. Strings are capped at 500 characters and arrays at 20 items. Event types and entity types are capped at 120 characters.

## Explorer
`GET /api/audit` requires `business_admin` inside the transaction. Categories are derived from event-type prefixes in `packages/shared/src/auditCategories.ts`. No audit row may be edited or deleted through the dashboard; the UI is read-only.

## Append-only status
**Not enforced at the database level:** the baseline RLS grants include UPDATE/DELETE on all tenant tables to the app role. Application code never exposes an audit mutation endpoint, but a compromised app-role credential could modify rows. A migration that revokes UPDATE/DELETE on `audit_logs` from `Callivio_app` (keeping worker/system inserts) is recommended and requires a careful deployment review because existing migrations grant broadly.

## Retention
No audit-specific TTL or partitioning exists. Business deletion cascades audit rows. Audit retention needs a business/legal decision.
