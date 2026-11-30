# CALLIVIO AI — Widget Configuration (PROMPT 18/60)

## Persisted settings
`widgetConfigSchema` (`packages/shared/src/index.ts:596-605`) validates hex color, position (`bottom-right|bottom-left`), title (≤160), subtitle (≤320), greeting (≤400), locale override, lead form and live chat flags. Allowed origins are stored separately on the key. All settings are written through `POST/PATCH /api/widget-keys`; frontend state is never the source of truth.

## Appearance
The existing LiveWidgetSettingsSurface provides a live preview using the same production `WidgetHeader`, bubbles, composer and launcher components. The keyed `/embed.js` response injects saved color, position and locale before the bundle, so the host page needs only one snippet.

## Operations
Keys can be paused/resumed or revoked; revoked keys cannot be re-enabled. Rotation is done by creating a new key and revoking the old one. Dashboard entry points are `/business/chat-widget` (new hub) and `/agents/[agentId]/channels/widget` (per-agent management).

## Feature gate
New key issuance is controlled by `isWidgetKeyIssuanceEnabled`; the hub displays a restricted notice when disabled.
