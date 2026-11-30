// What the Inbox page reads from its URL and asks /api/inbox for. The URL
// holds the filters (`channel`, `agent`) and the open item (`call`
// or `conversation`), so Home, an agent's menu or an email can link to any of
// them.

import type { CallOutcome } from "../../../../../packages/domain/src/server/callOutcome";

export const INBOX_CHANNELS = ["phone_call", "web_chat", "instagram", "sms", "web_call"] as const;
export type InboxChannel = (typeof INBOX_CHANNELS)[number];

export const INBOX_VIEWS = ["all", "unread", "open", "waiting_for_staff", "resolved", "archived", "assigned_to_me", "unassigned"] as const;
export type InboxView = (typeof INBOX_VIEWS)[number];

export const INBOX_CONVERSATION_STATUSES = ["open", "waiting_for_staff", "waiting_for_customer", "resolved", "archived"] as const;
export type InboxConversationStatus = (typeof INBOX_CONVERSATION_STATUSES)[number];

export type InboxAgent = { id: string; name: string };

export type InboxItem = {
  key: string;
  kind: "call" | "conversation";
  id: string;
  channel: InboxChannel;
  agent: InboxAgent | null;
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  preview: string | null;
  outcome: CallOutcome | null;
  status: string;
  automationState: string | null;
  inboxStatus: InboxConversationStatus | null;
  assignee: InboxAgent | null;
  unreadCount: number;
  priority: "low" | "normal" | "high" | null;
  occurredAt: string;
};

export type InboxPage = { items: InboxItem[]; nextCursor: string | null; agents: InboxAgent[]; instagramOffered?: boolean };

export type InboxMember = { id: string; name: string | null; email: string; role: string };

export type InboxFilters = {
  channel: InboxChannel | null;
  agentId: string | null;
  view: InboxView | null;
  search: string | null;
  assigneeId: string | null;
  unread: boolean | null;
  from: string | null;
  to: string | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/** The filters a URL asks for. A value the API would refuse counts as no filter. */
function validDate(value: string | null): string | null {
  return value && !Number.isNaN(Date.parse(value)) ? value : null;
}

export function inboxFilters(params: URLSearchParams): InboxFilters {
  const channel = params.get("channel");
  const agentId = params.get("agent");
  const view = params.get("view");
  const assigneeId = params.get("assignee");
  const unread = params.get("unread");
  return {
    channel: (INBOX_CHANNELS as readonly string[]).includes(channel ?? "") ? channel as InboxChannel : null,
    agentId: agentId && UUID.test(agentId) ? agentId : null,
    view: (INBOX_VIEWS as readonly string[]).includes(view ?? "") ? view as InboxView : null,
    search: params.get("search")?.slice(0, 120) || null,
    assigneeId: assigneeId && UUID.test(assigneeId) ? assigneeId : null,
    unread: unread === "true" ? true : unread === "false" ? false : null,
    from: validDate(params.get("from")),
    to: validDate(params.get("to")),
  };
}

export const INBOX_PAGE_SIZE = 50;

export function inboxRequestUrl(filters: InboxFilters, cursor?: string | null): string {
  const query = new URLSearchParams({ limit: String(INBOX_PAGE_SIZE) });
  if (filters.channel) query.set("channel", filters.channel);
  if (filters.agentId) query.set("agentId", filters.agentId);
  if (filters.view && filters.view !== "all") query.set("view", filters.view);
  if (filters.search) query.set("search", filters.search);
  if (filters.assigneeId) query.set("assigneeId", filters.assigneeId);
  if (filters.unread !== null) query.set("unread", String(filters.unread));
  if (filters.from) query.set("from", filters.from);
  if (filters.to) query.set("to", filters.to);
  if (cursor) query.set("cursor", cursor);
  return `/api/inbox?${query.toString()}`;
}

/** The same page with some parameters changed; null removes one. */
export function inboxHref(pathname: string, params: URLSearchParams, change: Record<string, string | null>): string {
  const next = new URLSearchParams(params.toString());
  for (const [key, value] of Object.entries(change)) {
    if (value === null) next.delete(key);
    else next.set(key, value);
  }
  const query = next.toString();
  return query ? `${pathname}?${query}` : pathname;
}

/** The parameters that open an item, closing any other. */
export function openItemChange(item: Pick<InboxItem, "kind" | "id">): Record<string, string | null> {
  return item.kind === "call" ? { call: item.id, conversation: null } : { conversation: item.id, call: null };
}

/** The item a URL opens, as an Inbox key, or null. */
export function openKey(params: URLSearchParams): string | null {
  const call = params.get("call");
  if (call) return `call:${call}`;
  const conversation = params.get("conversation");
  return conversation ? `conversation:${conversation}` : null;
}
