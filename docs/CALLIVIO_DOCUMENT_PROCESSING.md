# CALLIVIO AI — Document Processing (PROMPT 07/60)

## Supported uploads

`packages/domain/src/server/storage.ts:27-49` allows the content types accepted by the existing extraction pipeline: PDF, DOCX, plain text and Markdown (plus CSV where declared). Uploads require a SHA-256 checksum, are capped at 10 MB, and are stored under `<business>/knowledge/<uuid>/<safe-name>` with a 24-hour pending expiry. File names and MIME types are never trusted alone: the finalize step verifies stored object metadata and checksum.

## Pipeline

1. `POST /api/uploads` reserves the upload and returns a presigned target.
2. `PUT /api/uploads/content` streams bytes with exact content-type and length checks.
3. Finalize marks the `storageObject` ready, inserts a `knowledgeDocument` with `status='pending'`, and enqueues `knowledge.extractDocument` with a deterministic dedupe key (`knowledge:<doc>:extract`).
4. `apps/worker/src/handlers.ts:426-449` fetches bytes and runs `extractDocumentTextInThread` (`documentExtraction.ts`) in a worker thread with a 512 MB heap and 5-minute limit. PDF OCR is limited to 10 pages; DOCX uses ZIP-bomb inflation caps.
5. `indexKnowledgeText` → `indexDocumentText` chunks text (`chunkText`, 1800 chars/180 overlap, Markdown-aware), embeds via the configured provider, deletes old chunks, inserts new ones in batches, and sets `status='indexed'`, progress 100 and a new revision.
6. Snapshot refresh and realtime `document.progressed` events are emitted only after success.

## Status rules

- A document is shown as indexed only after extraction, chunking, embedding and persistence succeed.
- Failures call `markKnowledgeDocumentFailed`: error text, progress 0, revision bump, job failed, realtime error event and optional `website_import_failed` notification.
- Retry (`PATCH /api/knowledge/[id] {action:"retry"}`) bumps revision and enqueues a fresh job with a distinct dedupe key.
- Delete removes chunks, document, resolves notifications, expires the storage object and refreshes the snapshot.

## Idempotency and safety

Outbox dedupe keys and the deterministic job id (`sha256(type:idempotencyKey)`) prevent duplicate work. The business row is locked during indexing and plan limits are rechecked before embeddings are paid for. Revision checks prevent a delayed job from committing stale content.

## Observability

`GET /api/knowledge/embedding-status` reports total/matching/completed/pending/failed/missing chunk counts for the active embedding fingerprint. The Prompt 07 overview card consumes it; no new telemetry was added.

## Environment

`AI_EMBEDDING_*` (model, base URL, key, revision, timeouts, parallelism), `OPENAI_API_KEY` fallback, `STORAGE_PROVIDER` and S3 settings when used. No values are stored in the repository.

## Limitations

No processing-stage history table, no binary-content preview in the dashboard (only extracted text), and no automatic reprocessing on embedding-model change beyond the hourly `knowledge.reembedBusiness` job.
