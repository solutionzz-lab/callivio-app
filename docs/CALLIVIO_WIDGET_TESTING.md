# CALLIVIO AI — Widget Testing (PROMPT 18/60)

## Executed in this milestone
- New hub UI tests: **2 passed** (real key status/origins, snippet built from configured origin with React/Next examples).
- Widget settings UI tests: **20 passed** (from the combined admin suite).
- Loader unit tests (`packages/embed`): **24 passed**.
- Widget conversation domain test: **9 passed**.
- Navigation regression tests: **31 passed**.
- Typecheck and lint: **PASS** (0 lint errors, 27 pre-existing warnings).
- Production build: **PASS**.

## Existing suites relied upon
Widget route tests for session/config/history/stream/lead, `widget-chat-route.test.ts` (rate limits, handoff, aborted streams, 402, provider error sanitization), `widget-keys.test.ts`, `widget-policy.test.ts`, `widget-markdown.test.ts`, `embed.js` route tests, `widget-chat-client.test.tsx`, `widget-chat.e2e.ts` (gated by `WIDGET_E2E=1`).

## Coverage gaps
No dedicated CORS suite for all widget routes, no API-level tenant-isolation test, no per-turn idempotency test asserting the new `providerMessageId` behavior, no lead-alert test, and the widget chat E2E is not in the default `TESTS` set. These are documented rather than claimed.
