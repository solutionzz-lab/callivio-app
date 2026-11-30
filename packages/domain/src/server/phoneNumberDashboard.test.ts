import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  tx: undefined as unknown,
  forwarding: { detected: false, confirmed: false, forwardedFrom: null },
}));
vi.mock("@Callivio/db", async (original) => ({ ...(await original<typeof import("@Callivio/db")>()), withBusinessTransaction: async (_db: unknown, _context: unknown, callback: (tx: unknown) => unknown) => await callback(mocks.tx) }));
vi.mock("../authz", async (original) => ({ ...(await original<typeof import("../authz")>()), requireBusinessMembership: vi.fn() }));
vi.mock("./callForwarding", async (original) => ({ ...(await original<typeof import("./callForwarding")>()), callForwardingStatusInTransaction: async () => mocks.forwarding }));

import { getNumberForwardingStatus } from "./phoneNumberDashboard";

beforeEach(() => {
  mocks.forwarding = { detected: false, confirmed: false, forwardedFrom: null };
});

const context = { db: undefined as never };
const input = { userId: "user-1", businessId: "biz-1", phoneNumberId: "number-1" };

function useNumber(row: Record<string, unknown> | null) {
  mocks.tx = {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => (row ? [row] : []),
        }),
      }),
    }),
  };
}

const base = {
  id: "number-1",
  status: "active",
  reclaimScheduledAt: null,
  forwardingDetectedAt: null,
  forwardingConfirmedAt: null,
  forwardedFromE164: null,
};

describe("forwarding status", () => {
  it("returns null for a number outside the business", async () => {
    useNumber(null);
    await expect(getNumberForwardingStatus(context, input)).resolves.toBeNull();
  });
  it("reports connected only after a detected forwarded call", async () => {
    useNumber({ ...base, forwardingDetectedAt: new Date(), forwardedFromE164: "+14165550100" });
    const status = await getNumberForwardingStatus(context, input);
    expect(status).toMatchObject({ status: "connected", detected: true, forwardedFrom: "+14165550100" });
  });
  it("keeps a manual confirmation as verification pending", async () => {
    useNumber({ ...base, forwardingConfirmedAt: new Date() });
    mocks.forwarding = { detected: false, confirmed: true, forwardedFrom: null };
    const status = await getNumberForwardingStatus(context, input);
    expect(status).toMatchObject({ status: "verification_pending", detected: false, confirmed: true });
  });
  it("does not call an inactive number connected", async () => {
    useNumber({ ...base, status: "reclaiming", reclaimScheduledAt: new Date() });
    const status = await getNumberForwardingStatus(context, input);
    expect(status?.status).toBe("disconnected");
  });
});
