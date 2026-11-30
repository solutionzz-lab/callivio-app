# CALLIVIO AI — Knowledge Base (PROMPT 07/60)

## 1. What exists

The knowledge base is built on existing tenant-scoped models and services:

- **Sources**: `knowledgeDocuments` (uploads, website roots/pages), `knowledgeSnippets` (FAQs/text), `websiteIngestionJobs`, `knowledgeChunks` (pgvector), `storageObjects`, `agentKnowledgeExclusions`, `unansweredQuestions` (`packages/db/src/schema/index.ts:1165-1334,1389-1411`).
- **Pipeline**: uploads reserve → presigned PUT → finalize → `knowledge.extractDocument` worker → chunk → embed → index; websites enqueue `knowledge.crawlWebsite` → page documents → indexed chunks (`packages/domain/src/server/knowledge.ts`, `apps/worker/src/handlers.ts:426-610`, `packages/domain/src/server/storage.ts`).
- **Retrieval**: hybrid lexical + vector search with business and agent scoping (`searchKnowledgeEvidence`, `packages/domain/src/server/knowledge.ts:589-662`).
- **UI**: `/business/knowledge` (`LiveKnowledgeSurface`) and `/agents/[agentId]/knowledge` (`AgentKnowledgeSurface`), with real upload/website/text forms, source tables, page dialogs and unanswered-question handling.

## 2. Added in Prompt 07

- **Knowledge overview** (`src/components/knowledge/knowledge-overview.tsx`): real counts from `GET /api/knowledge/sources` and `GET /api/knowledge/embedding-status` — total sources, indexed, processing, failed, last successful sync and embedding health. Links to the real business-information settings.
- **Search and filters** (`knowledge-sources-table.tsx`): client-side search over real loaded rows plus source-type and status filters; pagination resets on filter change. Empty state now uses the shared `EmptyState` component.
- **FAQ categories** (`packages/shared/src/faqCategories.ts`): a generic, configurable category catalog stored as a stable `category:<id>` tag on snippets; the Add/Edit knowledge sheet exposes a translated category select. No salon-specific data is hardcoded.
- **Knowledge retrieval test** (`/api/knowledge/test` + `knowledge-test-panel.tsx`): a read-only retrieval preview that returns the passages the receptionist would receive, with outcome, mode, latency and source titles. It does **not** generate an answer or fabricate sources.

## 3. Dashboard structure

The page now shows: overview → add/selection actions → searchable source table → retrieval test → unanswered questions → forms/dialogs. Only implemented areas are exposed; processing history, version management and a generated-answer playground remain absent and are documented as such.

## 4. Tenant isolation

All APIs use `operatorRoute`, which resolves the business from the session and requires all supplied `businessId` values to agree. RLS and composite FKs scope rows. The retrieval test sends the active `businessId` explicitly so a mismatched client value is rejected. No cross-tenant content is included in overview counts or retrieval results.

## 5. Known limitations

- No typed status enums or DB CHECK constraints; statuses are app-level varchars.
- No ANN vector index; semantic search uses exact distance over eligible chunks with a 2s statement timeout.
- No stuck-job sweeper; stall detection is read-time only.
- FAQ categories are metadata tags, not a separate taxonomy table.
- Processing history and configuration versioning are not implemented.
- The retrieval test shows passages only; answer generation remains in the existing agent test playground.
