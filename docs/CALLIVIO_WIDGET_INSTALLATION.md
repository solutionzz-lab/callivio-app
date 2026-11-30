# CALLIVIO AI — Widget Installation (PROMPT 18/60)

## Snippet
`widgetEmbedSnippet(appOrigin, key)` (`packages/shared/src/widget.ts:38-45`) produces:

```html
<script src="https://YOUR-APP-ORIGIN/embed.js?key=wk_live_..." data-widget-key="wk_live_..." defer></script>
```

The hub generates this from `APP_BASE_URL` or the authenticated request's host; no production URL is invented. The key is public; it is not an API key or secret.

## Loading behavior
The loader is served by `/embed.js` with a short cache for keyed requests, injects styles at runtime, creates the launcher immediately, and only creates/loads the iframe on first open. It registers one global `window.Callivio` API (`open`, `close`, `toggle`) and removes listeners as needed. The keyed response prelude carries saved color/position/locale so a deploy does not need to rebuild the asset.

## Platforms
- **Plain HTML**: paste before `</body>`.
- **React**: append the script once in `useEffect` and remove it on cleanup.
- **Next.js**: use `next/script` with `strategy="afterInteractive"` in the root layout.

## Test
Open a page with the snippet from an allowed origin, click the launcher, send a message and confirm it appears in `/inbox?channel=web_chat`. Session creation fails with a readable error on an unauthorised origin; no private credentials are needed on the host website.

## Local/staging
Local development uses `http://localhost:13000` and allowed origins configured on the key; staging uses its own `APP_BASE_URL`. Operator/admin origins are allowed by the policy for testing where configured.
