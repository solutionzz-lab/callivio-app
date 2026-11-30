# CALLIVIO AI — Knowledge Security (PROMPT 07/60)

## Authorization

All knowledge APIs use `operatorRoute` (`apps/admin/src/lib/operator-request.ts:91-135`): signed-in session, reconciled `businessId` (query, header and body must agree), brand scope, route capability (`setup` for `/api/knowledge/**`) and business access. Domain writes call `requireBusinessAdmin`; reads call `requireBusinessMembership`.

## Data-layer boundaries

RLS forces tenant policies on all knowledge tables; composite `(business_id, agent_id)` FKs prevent a row from naming another business's agent. Chunk retrieval filters both `knowledge_chunks.business_id` and `knowledge_documents.business_id` and requires the document to be indexed and in scope. Deletion cascades chunks and resolves notifications. Storage objects are business-scoped with signed URLs and content-length/checksum verification.

## Upload safety

- Allowed content types only; 10 MB cap; SHA-256 required.
- Keys are generated server-side; original filenames are sanitized before display.
- Presigned PUT checks exact content type and length; finalize verifies stored metadata and checksum.
- No direct file path is accepted from the client.

## Crawler safety

`assertPublicHttpUrl` blocks non-http(s) schemes, credentials, localhost and all private/special IP ranges after DNS resolution; Firecrawl requests use `redirect:"error"`, page limits and timeouts. No downloaded script is executed.

## Prompt 07 additions

The retrieval-test endpoint passes the active business id in the request body; `operatorRoute` rejects a mismatched id. Overview counts and the source table operate only on data already returned by tenant-scoped APIs. FAQ categories are stored as plain tags and never interpreted as permissions.

## Known gaps

- DNS rebinding between URL validation and provider fetch is not prevented by socket pinning.
- Website result URLs are not re-validated individually.
- No typed status enums or DB CHECK constraints.
- No dedicated audit log entry for each knowledge read; search emits telemetry with business id and outcome.

## Tests

Existing suites cover tenant isolation (`agentKnowledge.integration.test.ts`), URL/SSRF safety (`urlSafety.test.ts`, `firecrawl.test.ts`), upload validation, indexing and search. Prompt 07 added `faqCategories.test.ts` and ran the knowledge UI suites; exact results are in the completion report.
