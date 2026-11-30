# CALLIVIO AI — Reporting System (PROMPT 14/60)

## Report builder
The Reports tab supports five real report types: call activity, missed calls, AI performance, appointments and customers/leads. It applies the shared business-timezone date range and shows a preview from the same tenant-scoped APIs used by the corresponding dashboard sections. No arbitrary SQL, custom query builder or saved-report schema is exposed.

## CSV export
`GET /api/analytics/export?reportType&from&to&search&timezone`:
- validates `reportType` against the allowlist;
- derives tenant scope from `operatorRoute`, never from a client-supplied business id;
- reuses `listCalls`/`listContacts` or tenant-scoped appointment queries;
- caps at 5,000 rows;
- quotes cells and prefixes formula starters (`= + - @ tab CR`) with `'`;
- returns `text/csv` with BOM, CRLF and `Cache-Control: no-store`;
- writes an `analytics.exported` audit row with report type, count, fields, range and timezone.

Transcripts and recordings are never exported.

## Status of advanced reporting
**Saved reports and scheduled reports are not implemented.** No schema, job or notification flow exists for them, so no fake scheduling controls are displayed. PDF export is also not implemented; CSV is the supported format.

## Limitations
Preview shows at most 20 rows; exports are generated synchronously under the 5,000-row cap. Large-tenant scheduled reporting would require a background job and storage design.
