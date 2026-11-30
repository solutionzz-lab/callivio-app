import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ tx: undefined as unknown, inserts: [] as Array<Record<string, unknown>> }));
vi.mock("@Callivio/db", async (original) => ({ ...(await original<typeof import("@Callivio/db")>()), withBusinessTransaction: async (_db: unknown, _context: unknown, callback: (tx: unknown) => unknown) => await callback(mocks.tx) }));
vi.mock("../authz", async (original) => ({ ...(await original<typeof import("../authz")>()), requireBusinessMembership: vi.fn() }));

import { createPrivacyRequest } from "./privacyRequests";

beforeEach(() => {
  mocks.inserts = [];
  mocks.tx = {
    insert: () => ({
      values: (values: Record<string, unknown>) => {
        mocks.inserts.push(values);
        return { returning: async () => [{ id: "request-1", kind: values.kind, status: values.status, metadata: values.metadata, createdAt: new Date(), updatedAt: new Date(), completedAt: null }], onConflictDoNothing: async () => undefined };
      },
    }),
  };
});

const context = { db: undefined as never };

describe("privacy requests", () => {
  it("records a pending export request and an audit event", async () => {
    const result = await createPrivacyRequest(context, { userId: "user-1", businessId: "biz-1", kind: "export", metadata: { source: "security_center" } });
    expect(result.status).toBe("pending");
    expect(mocks.inserts.map((entry) => entry.eventType)).toContain("privacy.export_requested");
    expect(mocks.inserts.find((entry) => entry.eventType)?.payload).toEqual({ status: "pending" });
  });
  it("does not delete anything when a delete request is created", async () => {
    await createPrivacyRequest(context, { userId: "user-1", businessId: "biz-1", kind: "delete" });
    expect(mocks.inserts.map((entry) => entry.eventType)).toContain("privacy.delete_requested");
    expect(mocks.inserts).toHaveLength(2);
  });
});
