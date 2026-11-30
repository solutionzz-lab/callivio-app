# CALLIVIO AI — Transcript System (PROMPT 10/60)

## Pipeline
Live turns are saved by the worker (`apps/worker/src/liveCalls.ts`) with retry, then written by `upsertTranscript` (`packages/domain/src/server/voice.ts:219`) inside a tenant transaction. The unique `(callId, sequence)` key makes repeated turns idempotent, and each update increments a revision and queues `transcript.upserted` for realtime. `expiresAt` follows the plan retention policy and is anchored to creation.

## Viewer
`getCallDetail` returns the full transcript ordered by sequence. The existing call detail surface renders caller/assistant bubbles; Prompt 10 adds in-transcript search, sequence numbers and a permission-gated copy-to-clipboard action. When no transcript exists the UI says so; it never invents turns.

## Privacy
Transcript rows are in `allTenantTables` with forced RLS, and retrieval filters on both `callId` and `businessId`. Transcripts are not part of the call CSV export. The viewer shows speaker text only; hidden agent prompts, tool payloads and reasoning are never stored in `transcripts`.

## Limitations
Stored segments have no per-segment timestamp, so recording seek-to-segment is not implemented and the viewer says so explicitly. `confidence` and `final` are stored but intentionally not presented as accuracy claims. There is no transcript reprocessing job.
