import { describe, expect, it } from "vitest";

import { inboxFilters, inboxHref, inboxRequestUrl, openItemChange, openKey } from "./inbox-data";

const AGENT = "00000000-0000-4000-8000-000000000001";
const params = (query: string) => new URLSearchParams(query);

describe("the Inbox URL", () => {
  it("reads its filters and drops values the API would refuse", () => {
    expect(inboxFilters(params(`channel=instagram&agent=${AGENT}`))).toEqual({ channel: "instagram", agentId: AGENT, view: null, search: null, assigneeId: null, unread: null, from: null, to: null });
    expect(inboxFilters(params("channel=fax&agent=front-desk&view=fax&unread=yes&from=bad"))).toEqual({ channel: null, agentId: null, view: null, search: null, assigneeId: null, unread: null, from: null, to: null });
    expect(inboxFilters(params("view=waiting_for_staff&search=Marie&assignee=" + AGENT + "&unread=true&from=2030-01-01"))).toEqual({ channel: null, agentId: null, view: "waiting_for_staff", search: "Marie", assigneeId: AGENT, unread: true, from: "2030-01-01", to: null });
  });

  it("asks the API for one page of what the filters keep", () => {
    expect(inboxRequestUrl({ channel: "phone_call", agentId: AGENT, view: null, search: null, assigneeId: null, unread: null, from: null, to: null }, "next")).toBe(`/api/inbox?limit=50&channel=phone_call&agentId=${AGENT}&cursor=next`);
    expect(inboxRequestUrl({ channel: null, agentId: null, view: "unread", search: "Ana", assigneeId: AGENT, unread: true, from: "2030-01-01", to: null })).toBe(`/api/inbox?limit=50&view=unread&search=Ana&assigneeId=${AGENT}&unread=true&from=2030-01-01`);
    expect(inboxRequestUrl({ channel: null, agentId: null, view: null, search: null, assigneeId: null, unread: null, from: null, to: null })).toBe("/api/inbox?limit=50");
  });

  it("opens one item at a time and keeps the filters", () => {
    const current = params("channel=sms&conversation=c1");
    expect(inboxHref("/inbox", current, openItemChange({ kind: "call", id: "k1" }))).toBe("/inbox?channel=sms&call=k1");
    expect(inboxHref("/inbox", params("call=k1"), { call: null })).toBe("/inbox");
    expect(openKey(params("call=k1"))).toBe("call:k1");
    expect(openKey(params("conversation=c1"))).toBe("conversation:c1");
    expect(openKey(params(""))).toBeNull();
  });
});
