# CALLIVIO AI — Widget Analytics (PROMPT 18/60)

## Available data
Widget conversations are stored as `conversations.channel = "web_chat"` with `widgetVisitorId`; the generic Inbox can filter `web_chat`, and generic analytics includes a `web_chat` channel share. Widget key `lastUsedAt` is updated on session creation and is the only installation-activity signal.

## New hub metrics
The `/business/chat-widget` overview shows active widget keys, last widget activity, issuance availability and the number of distinct allowed origins — all from `/api/widget-keys`. It does not present invented visitor counts, conversion rates or demographics.

## Metric definitions
- **Active widget**: key status `active` with a public key.
- **Last activity**: newest `lastUsedAt` across keys (session creation, not message count).
- **Allowed origins**: distinct normalized origins across active keys.

## Limitations
No per-key conversation count, lead attribution, appointment attribution, unique-visitor metric, error-rate view or average response time is computed here. The widget chat E2E spec exists but is gated by `WIDGET_E2E=1` and requires live service configuration.
