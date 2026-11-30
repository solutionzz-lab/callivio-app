# CALLIVIO AI — Agent Testing (PROMPT 06/60)

## 1. Existing test playground

`TestWindow` is a real sandbox:

- Text conversation posts to `/api/agent/test-chat` using the AI SDK and the selected agent id.
- `TEST MODE` is visible; replies are clearly test replies, not live customer interactions.
- Browser voice test is available only when the real WebRTC session endpoint and web-voice policy allow it.
- `/api/agent/test-window` returns the agent name, business name and assigned number for the test header.
- Errors, typing state, message limits and empty states are handled.

Prompt 06 did not build a second playground; the setup guide links to the real Test call control already present in the agent shell.

## 2. Side-effect safety

Test chats use a dedicated test channel/widget id and do not create real bookings, send real SMS, or transfer live customer calls. Voice tests create a GPT-Live session for the operator, not a carrier call. Where a safe voice test is unavailable, the UI must not offer a fake button — the existing capability checks govern this.

## 3. What can be inspected

- Greeting and personality from the saved agent settings.
- Knowledge retrieval through the agent's tools (answers grounded in approved knowledge).
- Unknown-information fallback and handoff suggestions.
- Tool execution telemetry in existing logs (`live.delegation`, agent actions), not exposed to customers.

## 4. Limitations

No dedicated tool-execution inspector, retrieval-confidence display, scenario runner, or transcript-level diff exists yet. These are future requirements; no simulated coverage was added in Prompt 06.

## 5. Verification performed in this milestone

Agent management, agent page composition and settings-section test suites were run after the changes; exact results are in the completion report. No claim is made about suites that were not executed.
