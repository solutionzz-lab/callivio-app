// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ toastError: vi.fn() }));
vi.mock("sonner", () => ({ toast: { error: mocks.toastError, success: vi.fn() } }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ i18n: { language: "en" }, t: (key: string) => key }) }));
vi.mock("@/hooks/use-active-business", () => ({ useActiveBusiness: () => ({ business: { businessId: "business" } }) }));
vi.mock("@/components/product-analytics", () => ({ useTelemetry: () => ({ track: vi.fn() }) }));
vi.mock("@/components/live-call-detail-surface", () => ({ LiveCallDetailSurface: () => <p>call detail</p> }));
vi.mock("./conversation-thread", () => ({ ConversationThread: () => <p>thread</p> }));

import { InboxConversationPanel } from "./inbox-conversation-panel";

const state = {
  id: "state-1", sourceKey: "conversation:c1", status: "open", assigneeUserId: null,
  unreadCount: 0, priority: null, resolvedAt: null, archivedAt: null,
};
const note = { id: "event-1", kind: "note", body: "Called back about parking", actorName: "Sam", createdAt: "2030-01-08T15:00:00Z" };
const clients: QueryClient[] = [];
beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => { cleanup(); clients.forEach((client) => client.clear()); clients.length = 0; vi.unstubAllGlobals(); });

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  clients.push(client);
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.startsWith("/api/inbox/state") && init?.method === "PATCH") return Response.json({ state });
    if (url.startsWith("/api/inbox/notes") && init?.method === "POST") return Response.json({ event: note }, { status: 201 });
    if (url.startsWith("/api/inbox/state")) return Response.json({ state });
    if (url.startsWith("/api/inbox/staff")) return Response.json({ members: [{ id: "user-1", name: "Sam", email: "sam@example.com", role: "scheduler" }] });
    if (url.startsWith("/api/inbox/notes")) return Response.json({ events: [note] });
    if (url.startsWith("/api/inbox/context")) return Response.json({ contactId: "contact-1", contact: { id: "contact-1", name: "Marie", phone: "+15145550100", email: null, leadStatus: null }, upcomingAppointments: [], pastAppointments: [], callCount: 1, conversationCount: 2 });
    if (url.startsWith("/api/inbox/assistance")) return Response.json({ summary: "Asked about parking", suggestedAction: "Reply with parking details", intent: "parking" });
    if (url.startsWith("/api/inbox/analytics")) return Response.json({ total: 4, byChannel: {}, open: 2, resolved: 1, unassigned: 1, unread: 1, handovers: 1, leads: 1 });
    return Response.json({});
  });
  vi.stubGlobal("fetch", fetchMock);
  render(<QueryClientProvider client={client}><InboxConversationPanel source={{ kind: "conversation", id: "c1" }} /></QueryClientProvider>);
  return fetchMock;
}

describe("the unified Inbox conversation panel", () => {
  it("shows staff controls and applies an authorized status change", async () => {
    const fetchMock = setup();
    expect(await screen.findByRole("button", { name: "inbox:actions.resolve" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "inbox:actions.resolve" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/inbox/state", expect.objectContaining({ method: "PATCH" })));
    const call = fetchMock.mock.calls.find(([url, init]) => url === "/api/inbox/state" && init?.method === "PATCH");
    expect(JSON.parse(String(call?.[1]?.body ?? "{}"))).toMatchObject({ status: "resolved", kind: "conversation", id: "c1" });
  });

  it("saves an internal note and shows it in the staff-only tab", async () => {
    const fetchMock = setup();
    await screen.findByRole("button", { name: "inbox:actions.resolve" });
    await userEvent.click(screen.getByRole("tab", { name: "inbox:tabs.notes" }));
    const textbox = await screen.findByRole("textbox", { name: "inbox:actions.notePlaceholder" });
    await userEvent.type(textbox, "Called back about parking");
    await userEvent.click(screen.getByRole("button", { name: "inbox:actions.saveNote" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/inbox/notes", expect.objectContaining({ method: "POST" })));
    expect(await screen.findByText("Called back about parking")).toBeTruthy();
  });

  it("labels AI assistance as a reviewable suggestion and shows CRM context", async () => {
    setup();
    await screen.findByRole("button", { name: "inbox:actions.resolve" });
    await userEvent.click(screen.getByRole("tab", { name: "inbox:tabs.insights" }));
    expect(await screen.findByText("inbox:assistance.label")).toBeTruthy();
    expect(screen.getByText("inbox:assistance.disclaimer")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /send suggestion/i })).toBeNull();
    await userEvent.click(screen.getByRole("tab", { name: "inbox:tabs.customer" }));
    expect(await screen.findByText("Marie")).toBeTruthy();
    expect(screen.getByRole("link", { name: "inbox:customer.openProfile" }).getAttribute("href")).toBe("/contacts/contact-1");
  });
});
