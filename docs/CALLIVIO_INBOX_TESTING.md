# Inbox testing

## Automated suites

- `apps/admin/src/components/inbox/inbox-data.test.ts` covers URL filters and server request construction.
- `apps/admin/src/components/inbox/inbox-page.test.tsx` covers call and chat rows, filters, channel gating, responsive panes, skeletons and empty states.
- `apps/admin/src/components/inbox/conversation-thread.test.tsx` covers the saved reply flow and handoff.
- `apps/admin/src/components/inbox/inbox-conversation-panel.test.tsx` covers assignment, status changes, notes, CRM context and labeled assistance.
- `apps/admin/app/api/inbox/route.test.ts` covers query validation and forwarding of team filters.
- `packages/domain/src/server/inboxCollaboration.test.ts` covers role permissions and source-key validation.
- `packages/domain/src/server/inbox.integration.test.ts` covers merge order, search, pagination and RLS.

## Gaps

Cross-tenant assignment and transcript access have no dedicated integration test yet. Run the reliability database suites with `Callivio_RELIABILITY_TEST_DATABASE_URL` to exercise the RLS policies. The SSE tests cover tenant filtering and reconnect refetch, but not a live Redis stream across two browser sessions.
