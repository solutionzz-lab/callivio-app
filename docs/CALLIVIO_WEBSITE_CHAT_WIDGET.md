# CALLIVIO AI — Website Chat Widget (PROMPT 18/60)

## Existing architecture reused
`packages/embed/src/index.ts` is a dependency-free IIFE loader that injects a launcher and a sandboxed iframe, requests a widget session on first open, and passes a signed token to `/embed/[key]`. The iframe (`widget-chat-client.tsx`) uses the existing AI SDK `useChat` streaming against `/api/widget/chat`, persists messages via `conversations.ts`, and supports lead capture, web voice and human handoff. Widget keys bind a public `wk_live_*` identifier to one business and agent, with allowed origins enforced on every request. No second agent runtime, knowledge base or CRM was created.

## Added in Prompt 18
- `/business/chat-widget` hub with Overview, Installation, Appearance, Conversations and Analytics tabs.
- Installation tab builds the snippet from the actual configured application origin (`APP_BASE_URL` or the request host), with plain HTML, React and Next.js examples.
- Inbound widget chat now passes the visitor's `messageId` as the provider reference so retried sends do not persist duplicate visitor messages.
- Settings menu entry and locale copy in all four interface languages.

## Supported capabilities
Knowledge-answering, services/hours, bookable availability and bookings (subject to booking mode), message taking, lead capture with contact dedupe, human handover when configured, browser voice calls, streaming responses and realtime conversation updates.

## Not added
No new AI provider, no file uploads, no fake widget, no invented origin verification, and no new pricing.
