import { beforeEach, describe, expect, it, vi } from "vitest";

import { auditLogs } from "@Callivio/db";

const mocks = vi.hoisted(() => ({ enqueueOutbox: vi.fn(), tx: undefined as unknown }));
vi.mock("@Callivio/db", async (original) => ({ ...(await original<typeof import("@Callivio/db")>()), enqueueOutbox: mocks.enqueueOutbox, withBusinessTransaction: async (_db: unknown, _context: unknown, callback: (tx: unknown) => unknown) => await callback(mocks.tx) }));
vi.mock("../authz", async (original) => ({ ...(await original<typeof import("../authz")>()), requireBusinessMembership: vi.fn() }));

import { archiveContact, createContactNote, setContactLead } from "./crm";

beforeEach(() => { vi.clearAllMocks(); });

const context = { db: undefined as never };
const input = { userId: "user-1", businessId: "biz-1", contactId: "contact-1" };

type QueryResult = { current?: Array<Record<string, unknown>>; updated?: Array<Record<string, unknown>>; inserted?: Array<Record<string, unknown>> };

function transaction(result: QueryResult) {
  const inserted: Array<{ table: unknown; values: Record<string, unknown> }> = [];
  const updates: Array<Record<string, unknown>> = [];
  mocks.tx = {
    select: () => ({ from: () => ({ where: () => ({ limit: () => ({ for: async () => result.current ?? [], then: (resolve: (value: unknown) => unknown) => resolve(result.current ?? []) }) }) }) }),
    update: () => ({ set: (values: Record<string, unknown>) => { updates.push(values); return { where: () => ({ returning: async () => result.updated ?? [], then: (resolve: (value: unknown) => unknown) => resolve(undefined) }) }; } }),
    insert: (table: unknown) => ({ values: (values: Record<string, unknown>) => {
      inserted.push({ table, values });
      return { returning: async () => result.inserted ?? [], then: (resolve: (value: unknown) => unknown) => resolve(undefined) };
    } }),
  };
  return { inserted, updates };
}

describe("contact lead changes", () => {
  it("rejects an unknown stage before touching the database", async () => {
    await expect(setContactLead(context, { ...input, leadStatus: "vip" as never })).rejects.toMatchObject({ status: 400 });
  });
  it("records the stage change and the actor", async () => {
    const { inserted, updates } = transaction({ current: [{ id: "contact-1", leadStatus: "new" }], updated: [{ id: "contact-1" }] });
    await expect(setContactLead(context, { ...input, leadStatus: "converted" })).resolves.toBe(true);
    expect(updates[0]).toMatchObject({ leadStatus: "converted" });
    expect(inserted).toEqual([{ table: auditLogs, values: expect.objectContaining({ eventType: "contact.lead_updated", actorUserId: "user-1", entityId: "contact-1" }) }]);
  });
  it("returns false for another tenant's contact", async () => {
    transaction({ current: [] });
    await expect(setContactLead(context, { ...input, leadStatus: "new" })).resolves.toBe(false);
  });
});

describe("contact notes", () => {
  it("rejects empty and oversized notes", async () => {
    await expect(createContactNote(context, { ...input, body: "  " })).rejects.toMatchObject({ status: 400 });
    await expect(createContactNote(context, { ...input, body: "x".repeat(4_001) })).rejects.toMatchObject({ status: 400 });
  });
  it("stores a note with its author and an audit entry", async () => {
    const { inserted } = transaction({ current: [{ id: "contact-1" }], inserted: [{ id: "note-1", body: "Called back", createdAt: new Date() }] });
    await expect(createContactNote(context, { ...input, body: "  Called back  " })).resolves.toMatchObject({ id: "note-1", body: "Called back" });
    expect(inserted).toHaveLength(2);
    expect(inserted[1]).toEqual({ table: auditLogs, values: expect.objectContaining({ eventType: "contact_note.created", actorUserId: "user-1" }) });
  });
});

describe("safe archival", () => {
  it("sets archivedAt instead of deleting history", async () => {
    const { updates } = transaction({ updated: [{ id: "contact-1" }] });
    await expect(archiveContact(context, input)).resolves.toBe(true);
    expect(updates[0]).toMatchObject({ archivedAt: expect.any(Date) });
  });
});
