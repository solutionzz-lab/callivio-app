# Voice Intelligence Security

Voice Intelligence integrates with the existing security framework (Prompt 16).

## Tenant isolation

- All Voice Intelligence tables are tenant-scoped via `business_id`.
- Row-Level Security (RLS) is enforced on all tables.
- Cross-tenant access is rejected at the database level.

## RBAC permissions

- `voice_intelligence.view` - View dashboard (viewer+)
- `voice_intelligence.calls.view` - View call list (viewer+)
- `voice_intelligence.evaluations.view` - View evaluations (viewer+)
- `voice_intelligence.evaluations.review` - Review/correct evaluations (scheduler+)
- `voice_intelligence.classifications.manage` - Manage knowledge gaps (business_admin+)
- `voice_intelligence.knowledge_gaps.view` - View knowledge gaps (viewer+)
- `voice_intelligence.recommendations.manage` - Manage recommendations (business_admin+)
- `voice_intelligence.reports.export` - Export reports (business_admin+)

## Privacy controls

- Transcript and recording access follows existing call detail authorization.
- Internal quality notes are private (not visible to customers).
- Audit metadata is scrubbed of sensitive data.
- No voice recording consent field exists (consent is implied by calling).
- Retention policies apply to all Voice Intelligence data.

## Audit logging

- Evaluation persistence: `voice_intelligence.evaluation.persisted`
- Evaluation failure: `voice_intelligence.evaluation.failed`
- Evaluation review: `voice_intelligence.evaluation.reviewed`
- All audit events include actor user ID, business ID, and relevant payload.
