# CALLIVIO AI — Website Import (PROMPT 07/60)

## Existing implementation

A business adds a website through `POST /api/knowledge` with `sourceType:"website"`. `createKnowledgeDocument` normalizes the URL, locks the business row, dedupes by `(business, sourceUrl)`, reuses stalled failed/cancelled rows, inserts the root document with `status='processing'`, creates a `websiteIngestionJobs` row and enqueues `knowledge.crawlWebsite`.

`apps/worker/src/handlers.ts:450-538` walks status `queued → crawling → indexing → completed`, respects cancellation and revision changes per page, counts page failures, and defers transient 429/5xx provider errors without spending an attempt. Each page becomes a `knowledgeDocument` with `website_document_id` pointing at the root and is indexed only if the import is still active at the expected revision.

## Safeguards

- `assertPublicHttpUrl` (`packages/providers/src/crawling/urlSafety.ts:69-78`) requires http/https, rejects credentials and localhost, resolves all DNS addresses, and blocks private, loopback, link-local, CGNAT, cloud-metadata, documentation and NAT64 ranges.
- `firecrawl.ts` calls it before crawling, uses `redirect:"error"`, clamps page count 1–1000, applies a 5-minute deadline and retries transient errors; pagination URLs must stay on the same origin and path.
- `normalizeWebsiteSourceUrl` provides a second URL check with 422 errors.
- Downloaded content is treated as text only; no scripts are executed.

## UI

`ImportWebsiteKnowledgeSheet` collects the URL; `WebsiteImportProgress` shows queued/crawling/indexing/completed/failed/stalled with imported and indexed counts; `WebsitePagesDialog` lists pages with enable/disable, remove and re-import. The Prompt 07 overview counts websites as sources and marks stalled imports as processing/failed based on the existing health helper.

## Limitations

- Requires `FIRECRAWL_API_KEY` (or `FIRECRAWL_BASE_URL`); without it the import fails with a real error and is not presented as working.
- DNS is validated once before the provider request; rebinding between validation and fetch is not prevented at socket level. Returned page URLs are not independently re-validated.
- No robots.txt parser is present; crawling follows the provider's own crawl options and page limits.
- No per-source crawl history beyond the current job snapshot.
