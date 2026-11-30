import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  tx: undefined as unknown,
  roleOutcome: "changed" as string,
  invitation: null as Record<string, unknown> | null,
  inserts: [] as Array<Record<string, unknown>>,
  updates: [] as Array<Record<string, unknown>>,
}));
vi.mock("@Callivio/db", async (original) => ({ ...(await original<typeof import("@Callivio/db")>()), withBusinessTransaction: async (_db: unknown, _context: unknown, callback: (tx: unknown) => unknown) => await callback(mocks.tx) }));
vi.mock("../authz", async (original) => ({ ...(await original<typeof import("../authz")>()), requireBusinessAdmin: vi.fn() }));
vi.mock("./tenancy", async (original) => ({
  ...(await original<typeof import("./tenancy")>()),
  lockBusinessTeam: vi.fn(),
  invitationUrl: (token: string) => `https://example.invalid/accept-invite?token=${token}`,
  updateMemberRoleInTransaction: async () => mocks.roleOutcome,
}));

import { resendInvitation, updateMemberRole } from "./teamManagement";

beforeEach(() => {
  mocks.inserts = [];
  mocks.updates = [];
  mocks.invitation = null;
  mocks.roleOutcome = "changed";
  mocks.tx = {
    execute: async () => ({ rows: [] }),
    select: () => ({ from: () => ({ where: () => ({ limit: async () => (mocks.invitation ? [mocks.invitation] : []) }) }) }),
    update: () => ({ set: (values: Record<string, unknown>) => { mocks.updates.push(values); return { where: async () => undefined }; } }),
    insert: () => ({ values: (values: Record<string, unknown>) => { mocks.inserts.push(values); return { onConflictDoNothing: () => ({ returning: async () => [], then: (resolve: (value: unknown) => unknown) => resolve([]) }), then: (resolve: (value: unknown) => unknown) => resolve(undefined) }; } }),
  };
});

const context = { db: undefined as never };
const input = { userId: "user-1", businessId: "biz-1", invitationId: "inv-1" };

describe("team member role change", () => {
  it("returns final_owner without writing an audit row", async () => {
    mocks.roleOutcome = "final_owner";
    await expect(updateMemberRole(context, { ...input, membershipId: "member-1", role: "viewer" })).resolves.toBe("final_owner");
    expect(mocks.inserts).toHaveLength(0);
  });
  it("audits an actual role change", async () => {
    await expect(updateMemberRole(context, { ...input, membershipId: "member-1", role: "viewer" })).resolves.toBe("changed");
    expect(mocks.inserts).toEqual([expect.objectContaining({ eventType: "team.member_role_changed", actorUserId: "user-1" })]);
  });
});

describe("invitation resend", () => {
  it("does nothing for a missing or resolved invitation", async () => {
    await expect(resendInvitation(context, input)).resolves.toBeNull();
    expect(mocks.updates).toHaveLength(0);
    expect(mocks.inserts).toHaveLength(0);
  });
  it("rotates the token and records an audit event without logging the token", async () => {
    mocks.invitation = { id: "inv-1", normalizedEmail: "member@example.com", role: "viewer", expiresAt: new Date(Date.now() + 60_000), tokenHash: "old" };
    const result = await resendInvitation(context, input);
    expect(result?.invitationId).toBe("inv-1");
    expect(mocks.updates).toHaveLength(1);
    expect(mocks.updates[0]).not.toHaveProperty("token");
    const events = mocks.inserts.map((entry) => entry.eventType);
    expect(events).toContain("team.invitation_resent");
  });
});
