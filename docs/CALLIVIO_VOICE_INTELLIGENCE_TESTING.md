# Voice Intelligence Testing

## Automated tests

### Domain tests
- `packages/domain/src/server/voiceIntelligence.ts` - domain service for evaluations, sentiment/intent, knowledge gaps, recommendations
- Tests cover: permission enforcement, idempotent evaluation creation, null handling

### Worker tests
- `call.analyze` job handler - async processing of call analysis
- Tests cover: idempotency, partial transcripts, provider errors

### API tests
- `GET /api/voice-intelligence/dashboard` - dashboard summary
- `GET /api/voice-intelligence/calls` - call list with evaluation status
- `GET /api/voice-intelligence/evaluations/[callId]` - evaluation detail
- `POST /api/voice-intelligence/evaluations/[callId]` - review/correct evaluation
- `GET /api/voice-intelligence/knowledge-gaps` - knowledge gaps list
- `GET/POST /api/voice-intelligence/recommendations` - recommendations list and management

### Frontend tests
- `apps/admin/src/components/voice-intelligence-surface.tsx` - dashboard UI component

## Test coverage gaps

- Cross-tenant access tests
- Transcript access authorization tests
- Evaluation versioning tests
- Knowledge gap deduplication tests
- Recommendation lifecycle tests
- Full end-to-end integration tests require a running database and worker

## Build verification

- `pnpm typecheck` - PASS
- `pnpm lint` - PASS (0 errors, 27 pre-existing warnings)
- `pnpm --filter @Callivio/admin build` - PASS
- `pnpm --filter @Callivio/worker typecheck` - PASS
- `pnpm --filter @Callivio/domain typecheck` - PASS
- `pnpm --filter @Callivio/db typecheck` - PASS
