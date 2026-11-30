// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

import { IntegrationsHubSurface } from "./integrations-hub-surface";

const translate = vi.hoisted(() => vi.fn((key: string) => key));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ i18n: { language: "en" }, t: translate }) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/integrations", useRouter: () => ({ push: vi.fn() }) }));

const clients: QueryClient[] = [];
afterEach(() => { cleanup(); clients.forEach((client) => client.clear()); clients.length = 0; });

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  clients.push(client);
  client.setQueryData(["businesses"], { businesses: [{ businessId: "business", active: true }] });
  client.setQueryData(["integrations", "business"], { integrations: [], calendarConnections: [] });
  client.setQueryData(["integrations-health", "business"], {
    integrations: [
      { id: "google", name: "Google Calendar", category: "calendar", status: "healthy", detail: "Connected" },
      { id: "webhooks", name: "Webhooks", category: "developer", status: "degraded", detail: "1 endpoint failing" },
    ],
    checkedAt: "2026-11-25T12:00:00.000Z",
    note: "local",
  });
  client.setQueryData(["integration-activity", "business"], { events: [] });
  render(<QueryClientProvider client={client}><IntegrationsHubSurface /></QueryClientProvider>);
}

describe("integrations hub", () => {
  it("shows real health states and categories", () => {
    setup();
    expect(screen.getAllByText("integrationsHub.status.healthy").length).toBeGreaterThan(0);
    expect(screen.getAllByText("integrationsHub.status.degraded").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Google Calendar").length).toBeGreaterThan(0);
  });
  it("does not offer a WhatsApp connect action", () => {
    setup();
    const disabled = screen.getByRole("button", { name: "integrationsHub.actions.unavailable" });
    expect(disabled).toBeTruthy();
    expect((disabled as HTMLButtonElement).disabled).toBe(true);
  });
});
