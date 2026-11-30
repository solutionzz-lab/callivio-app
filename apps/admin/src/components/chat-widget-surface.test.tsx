// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ChatWidgetSurface } from "./chat-widget-surface";

const translate = vi.hoisted(() => vi.fn((key: string) => key));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ i18n: { language: "en" }, t: translate }) }));

const clients: QueryClient[] = [];
afterEach(() => { cleanup(); clients.forEach((client) => client.clear()); clients.length = 0; });

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  clients.push(client);
  client.setQueryData(["businesses"], { businesses: [{ businessId: "business", active: true }] });
  client.setQueryData(["widget-keys", "business"], {
    keys: [{ id: "key-1", key: "wk_live_abcdefghijklmnopqrstuvwx", label: "Main site", status: "active", agentId: "agent-1", allowedOrigins: ["https://example.com"], lastUsedAt: "2026-11-25T12:00:00.000Z", createdAt: "2026-11-01T12:00:00.000Z" }],
    issuanceEnabled: true,
  });
  render(<QueryClientProvider client={client}><ChatWidgetSurface appOrigin="https://app.example.test" /></QueryClientProvider>);
}

describe("website chat widget hub", () => {
  it("shows real widget status and allowed origins", () => {
    setup();
    expect(screen.getByText("Main site")).toBeTruthy();
    expect(screen.getByText("https://example.com")).toBeTruthy();
  });
  it("builds the installation snippet from the configured app origin", async () => {
    setup();
    await userEvent.click(screen.getByRole("tab", { name: "chatWidgetHub.tabs.installation" }));
    expect(screen.getAllByText(/https:\/\/app\.example\.test\/embed\.js/).length).toBeGreaterThan(0);
    expect(screen.getByText(/next\/script/)).toBeTruthy();
  });
});
