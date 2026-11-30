// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BillingInvoicesSurface } from "./billing-invoices-surface";

const route = vi.hoisted(() => ({ pathname: "/workspace/billing/invoices" }));
const translate = vi.hoisted(() => vi.fn((key: string) => key));
vi.mock("next/navigation", () => ({ usePathname: () => route.pathname }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ i18n: { language: "en" }, t: translate }) }));

const clients: QueryClient[] = [];
let fetchMock: ReturnType<typeof vi.fn>;

function setup(rows: Array<Record<string, unknown>> = []) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  clients.push(client);
  client.setQueryData(["businesses"], { businesses: [{ businessId: "business", active: true }] });
  fetchMock = vi.fn(async () => Response.json({ transactions: rows, pagination: { total: rows.length, hasNext: false } }));
  vi.stubGlobal("fetch", fetchMock);
  render(<QueryClientProvider client={client}><BillingInvoicesSurface /></QueryClientProvider>);
  return fetchMock;
}

beforeEach(() => { route.pathname = "/workspace/billing/invoices"; });
afterEach(() => { cleanup(); clients.forEach((client) => client.clear()); clients.length = 0; vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe("billing invoice history", () => {
  it("shows provider-confirmed transactions with an invoice link", async () => {
    setup([{ id: "tx-1", kind: "order", sourceId: "order-1", status: "succeeded", amountCents: 2900, refundedAmountCents: 0, currency: "usd", description: "Starter monthly", invoiceUrl: "https://example.invalid/invoice", occurredAt: "2026-11-01T12:00:00Z" }]);
    expect(await screen.findByText("Starter monthly")).toBeTruthy();
    expect(screen.getByRole("link", { name: "billingManagement.invoices.open" })).toBeTruthy();
  });
  it("shows an honest empty state", async () => {
    setup();
    expect(await screen.findByText("billingManagement.invoices.empty")).toBeTruthy();
  });
  it("sends search server-side", async () => {
    const fetch = setup();
    const input = await screen.findByRole("textbox", { name: "billingManagement.invoices.search" });
    await userEvent.type(input, "starter");
    await waitFor(() => expect(fetch.mock.calls.some(([url]) => String(url).includes("search=starter"))).toBe(true));
  });
});
