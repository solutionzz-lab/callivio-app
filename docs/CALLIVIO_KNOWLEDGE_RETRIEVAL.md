# CALLIVIO AI — Knowledge Retrieval (PROMPT 07/60)

## Runtime path

`searchKnowledgeEvidence` (`packages/domain/src/server/knowledge.ts:589-662`) runs two searches in parallel:

- **Lexical**: PostgreSQL `to_tsquery('simple')` over chunk content and document titles with `ts_rank_cd`.
- **Semantic**: query embedding via `AI_EMBEDDING_*`, exact `<=>` distance over chunks whose embedding status is `completed` and whose fingerprint matches the configured embedding provider.

Results are fused (`fuseKnowledgeRanks`, top 6), revision-rechecked, expanded with neighboring chunks under a 3000-token budget, and returned with `outcome: found | empty | unavailable`, `mode: hybrid | keyword` and `durationMs`.

## Tenant and agent scoping

Every SQL path filters `business_id` on both chunks and documents, requires `d.status='indexed'`, and applies `documentInScope` / `snippetInScope`: active flags, source-active flags, parent-site state, owner agent and exclusions. Without an agent, the default agent's scope is used. No cross-business passage can be returned.

## Agent integration

`packages/agent-core/src/tools.ts` calls the search service with the snapshot's agent id and call context. Retrieved passages are treated as **data**, never instructions. Snapshot FAQs are matched separately and evidence outranks them inside the token budget. An empty result records an unanswered question for later knowledge work; tool failures fall back to snapshot snippets.

## Prompt 07 test endpoint

`POST /api/knowledge/test` accepts `{ businessId, query, agentId? }` through `operatorRoute` and returns the same retrieval result without invoking a model: `{ outcome, mode, durationMs, matches: [{ title, excerpt, sourceUrl, sequence }] }`. The dashboard panel labels this as a retrieval preview and explicitly says no customer reply is generated. It never invents a source.

## Limitations

No generated answer or answer-quality score in this panel; use the existing agent test playground for answers. No ANN index, no cross-encoder reranking, no confidence score beyond rank, and no ability to inspect internal prompts or embeddings.
