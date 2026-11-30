import { describe, expect, it } from "vitest";

import { AuthorizationError } from "../authz";
import { INBOX_ACTIONS, parseInboxSource, requireInboxPermission } from "./inboxCollaboration";

describe("Inbox permissions", () => {
  it("lets viewers read but not assign, resolve or write notes", () => {
    expect(() => requireInboxPermission("viewer", "inbox.view")).not.toThrow();
    expect(() => requireInboxPermission("viewer", "inbox.customer_context.view")).not.toThrow();
    expect(() => requireInboxPermission("viewer", "inbox.conversations.assign")).toThrow(AuthorizationError);
    expect(() => requireInboxPermission("viewer", "inbox.conversations.resolve")).toThrow(AuthorizationError);
    expect(() => requireInboxPermission("viewer", "inbox.notes.create")).toThrow(AuthorizationError);
  });

  it("gives schedulers conversation actions and reserves archiving and analytics for admins", () => {
    expect(() => requireInboxPermission("scheduler", "inbox.conversations.assign")).not.toThrow();
    expect(() => requireInboxPermission("scheduler", "inbox.conversations.reply")).not.toThrow();
    expect(() => requireInboxPermission("scheduler", "inbox.notes.create")).not.toThrow();
    expect(() => requireInboxPermission("scheduler", "inbox.conversations.archive")).toThrow(AuthorizationError);
    expect(() => requireInboxPermission("scheduler", "inbox.analytics.view")).toThrow(AuthorizationError);
    expect(() => requireInboxPermission("business_admin", "inbox.conversations.archive")).not.toThrow();
    expect(() => requireInboxPermission("business_admin", "inbox.analytics.view")).not.toThrow();
  });

  it("names all nine documented permissions", () => {
    expect(INBOX_ACTIONS).toHaveLength(9);
  });
});

describe("Inbox source keys", () => {
  it("accepts only one existing kind and a UUID", () => {
    expect(parseInboxSource("conversation:00000000-0000-4000-8000-000000000001")).toEqual({ kind: "conversation", id: "00000000-0000-4000-8000-000000000001" });
    expect(parseInboxSource("call:00000000-0000-4000-8000-000000000001")).toEqual({ kind: "call", id: "00000000-0000-4000-8000-000000000001" });
    expect(parseInboxSource("email:00000000-0000-4000-8000-000000000001")).toBeNull();
    expect(parseInboxSource("call:not-a-uuid")).toBeNull();
  });
});
