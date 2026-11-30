"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, AtSign, CheckCheck, Circle, Globe, Inbox, MessageSquare, Monitor, Phone, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { HiddenTextSkeleton } from "@/components/loading-skeletons";
import { PageHeader } from "@/components/page-header";
import { useTelemetry } from "@/components/product-analytics";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { ScrollRow } from "@/components/ui/scroll-row";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useActiveBusiness } from "@/hooks/use-active-business";
import { useIsMobile } from "@/hooks/use-mobile";
import { formatCallOutcomeSummary } from "@/lib/call-outcome";
import { getChannelLabel, getContactDisplayName } from "@/lib/contact-display";
import { formatDateTime } from "@/lib/locale";
import { subscribeRealtimeQuery } from "@/lib/realtime-query";
import { requestJson } from "@/lib/request-json";
import { cn } from "@/lib/utils";
import { InboxConversationPanel } from "./inbox-conversation-panel";
import { INBOX_CHANNELS, INBOX_VIEWS, inboxFilters, inboxHref, inboxRequestUrl, openItemChange, openKey, type InboxChannel, type InboxItem, type InboxMember, type InboxPage as InboxResponse, type InboxView } from "./inbox-data";

const CHANNEL_ICONS: Record<InboxChannel, LucideIcon> = { phone_call: Phone, web_call: Monitor, web_chat: Globe, instagram: AtSign, sms: MessageSquare };
const VIEW_ICONS: Record<InboxView, LucideIcon> = { all: Inbox, unread: Circle, open: MessageSquare, waiting_for_staff: Phone, resolved: CheckCheck, archived: Inbox, assigned_to_me: CheckCheck, unassigned: Circle };

const VIEW_LABELS: Record<InboxView, string> = {
  all: "inbox:views.all",
  unread: "inbox:views.unread",
  open: "inbox:views.open",
  waiting_for_staff: "inbox:views.waiting",
  resolved: "inbox:views.resolved",
  archived: "inbox:views.archived",
  assigned_to_me: "inbox:views.assignedToMe",
  unassigned: "inbox:views.unassigned",
};

function useInbox(filters: ReturnType<typeof inboxFilters>) {
  const { business } = useActiveBusiness();
  const queryClient = useQueryClient();
  const businessId = business?.businessId;
  const inbox = useInfiniteQuery({
    queryKey: ["inbox", businessId, filters],
    queryFn: ({ pageParam }) => requestJson<InboxResponse>(inboxRequestUrl(filters, pageParam)),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: Boolean(business),
    // Keeps the list and the open item on screen while a new filter loads.
    placeholderData: keepPreviousData,
  });
  useEffect(() => {
    if (!businessId) return;
    return subscribeRealtimeQuery(queryClient, businessId, ["inbox", businessId], ["call.started", "call.updated", "call.completed", "message.upserted", "message.deliveryUpdated", "conversation.updated"]);
  }, [businessId, queryClient]);
  const items = useMemo(() => {
    // A new message can move a thread up between two pages; keep its newer, earlier row.
    const seen = new Set<string>();
    return (inbox.data?.pages ?? []).flatMap((page) => page.items).filter((item) => !seen.has(item.key) && Boolean(seen.add(item.key)));
  }, [inbox.data]);
  const staff = useQuery({ queryKey: ["inbox", "staff", businessId], queryFn: () => requestJson<{ members: InboxMember[] }>("/api/inbox/staff"), enabled: Boolean(business) });
  const first = inbox.data?.pages[0];
  return { inbox, items, agents: first?.agents ?? [], members: staff.data?.members ?? [], instagramOffered: first?.instagramOffered === true, loading: !business || inbox.isPending };
}

function InboxRow({ href, item, onOpen, selected, showAgent }: { href: string; item: InboxItem; onOpen: () => void; selected: boolean; showAgent: boolean }) {
  const { i18n, t } = useTranslation("calls");
  const Icon = CHANNEL_ICONS[item.channel];
  const title = getContactDisplayName({ name: item.contactName, phone: item.contactPhone, email: item.contactEmail, channels: [item.channel] }, i18n.language, t);
  // A call says what came of it, in the operator's language, as its own page does.
  const preview = item.outcome && item.outcome.kind !== "none" ? formatCallOutcomeSummary(item.outcome, i18n.language, t) : item.preview;
  return (
    <Link aria-current={selected ? "true" : undefined} className={cn("flex w-full flex-col gap-1 rounded-md px-2 py-2 type-body hover:bg-muted", selected && "bg-muted")} href={href} onClick={onOpen} scroll={false}>
      <span className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-2">
        <span className="ph-mask truncate type-item-title">{title}</span>
        <span className="type-caption text-muted-foreground">{formatDateTime(item.occurredAt, i18n.language, { month: "short", day: "numeric" })}</span>
      </span>
      {preview ? <span className="ph-mask line-clamp-2 text-muted-foreground">{preview}</span> : null}
      <span className="flex min-w-0 items-center gap-1.5 type-caption text-muted-foreground">
        <Icon aria-hidden="true" className="size-3.5 shrink-0" /><span>{getChannelLabel(item.channel, t)}</span>
        {item.inboxStatus ? <span className="truncate">· {t(`inbox:status.${item.inboxStatus}`)}</span> : null}
        {item.assignee ? <span className="truncate">· {item.assignee.name}</span> : null}
        {item.unreadCount > 0 ? <span aria-label={t("inbox:unreadBadge")} className="size-2 shrink-0 rounded-full bg-primary" /> : null}
        {item.priority === "high" ? <span className="truncate">· {t("inbox:priorityValues.high")}</span> : null}
        {showAgent && item.agent ? <><span aria-hidden="true">·</span><span className="truncate">{item.agent.name}</span></> : null}
      </span>
    </Link>
  );
}

function RowsSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-1">
      {Array.from({ length: 6 }, (_, index) => (
        <div className="flex flex-col gap-1.5 px-2 py-2" key={index}>
          <div className="flex justify-between gap-2"><Skeleton className="h-4 w-32" /><Skeleton className="h-3 w-10" /></div>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-3 w-24" />
        </div>
      ))}
    </div>
  );
}

/** The element that scrolls the page around the Inbox: on phones, the dashboard's content area. */
function pageScroller(element: HTMLElement | null): HTMLElement | null {
  for (let node = element?.parentElement ?? null; node; node = node.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(node).overflowY)) return node;
  }
  return null;
}

/**
 * On phones the Inbox flows in the page's own scroll, so opening an item starts it at the top and
 * going back returns the list to where it was. From tablets up each pane scrolls itself.
 */
function usePhoneScroll(open: string | null) {
  const isMobile = useIsMobile();
  const sectionRef = useRef<HTMLElement>(null);
  const listScroll = useRef(0);
  const lastOpen = useRef(open);
  // Read before the list hides, since the shorter page clamps the scroll once it lays out.
  const rememberListScroll = () => { if (!lastOpen.current) listScroll.current = pageScroller(sectionRef.current)?.scrollTop ?? 0; };
  useLayoutEffect(() => {
    const previous = lastOpen.current;
    lastOpen.current = open;
    if (previous === open || !isMobile) return;
    const scroller = pageScroller(sectionRef.current);
    if (scroller) scroller.scrollTop = open ? 0 : listScroll.current;
  }, [isMobile, open]);
  return { sectionRef, rememberListScroll };
}

/**
 * Every call, text, website chat and Instagram thread in one list. The URL
 * holds the filters and the open item, so any page can link into it. When the
 * page is too narrow for the list and a readable detail side by side (under
 * 50rem, which keeps the detail at least 30rem wide), it shows one at a time:
 * the open item fills the page, with a way back to the list. On phones the
 * list and the open item scroll with the page; from tablets up each pane
 * scrolls on its own.
 */
export function InboxPage() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useTranslation(["inbox", "common"]);
  const telemetry = useTelemetry();
  const { business } = useActiveBusiness();
  const filters = inboxFilters(params);
  const { inbox, items, agents, members, instagramOffered, loading } = useInbox(filters);
  const hasChoice = agents.length > 1;
  const [search, setSearch] = useState(filters.search ?? "");
  useEffect(() => setSearch(filters.search ?? ""), [filters.search]);

  const open = openKey(params);
  const callId = params.get("call");
  const conversationId = params.get("conversation");
  const { sectionRef, rememberListScroll } = usePhoneScroll(open);
  const channels = INBOX_CHANNELS.filter((channel) => channel !== "instagram" || instagramOffered || filters.channel === "instagram");
  const href = (change: Record<string, string | null>) => inboxHref(pathname, params, change);
  const filterBy = (change: Record<string, string | null>) => router.replace(href(change), { scroll: false });
  const closeHref = href({ call: null, conversation: null });
  const back = <Button aria-label={t("inbox:back")} className="@min-[50rem]/inbox:hidden" nativeButton={false} role="link" render={<Link href={closeHref} scroll={false} />} size="icon-sm" variant="ghost"><ArrowLeft /></Button>;
  const openRow = (item: InboxItem) => {
    rememberListScroll();
    if (business && item.kind === "conversation") telemetry.track("web.messages.thread_opened", { businessId: business.businessId, conversationId: item.id, channel: item.channel });
  };

  const navButton = (view: InboxView) => {
    const Icon = VIEW_ICONS[view];
    return <Button aria-current={filters.view === view ? "page" : undefined} className="justify-start" key={view} onClick={() => filterBy({ view: view === "all" ? null : view, channel: null })} size="sm" variant={filters.view === view ? "secondary" : "ghost"}><Icon aria-hidden="true" className="size-4" />{t(VIEW_LABELS[view])}</Button>;
  };
  return (
    <section className="@container/inbox flex min-w-0 gap-4 md:h-full" data-slot="inbox" ref={sectionRef}>
      <nav aria-label={t("inbox:views.all")} className="hidden w-44 shrink-0 flex-col gap-1 @min-[64rem]/inbox:flex" data-slot="inbox-nav">
        {INBOX_VIEWS.map(navButton)}
        <p className="mt-3 px-2 type-caption uppercase tracking-wide text-muted-foreground">{t("inbox:views.channels")}</p>
        {channels.map((channel) => {
          const Icon = CHANNEL_ICONS[channel];
          return <Button aria-pressed={filters.channel === channel} className="justify-start" key={channel} onClick={() => filterBy({ channel: filters.channel === channel ? null : channel, view: null })} size="sm" variant={filters.channel === channel ? "secondary" : "ghost"}><Icon aria-hidden="true" className="size-4" />{getChannelLabel(channel, t)}</Button>;
        })}
      </nav>
      <div className={cn("flex w-full min-w-0 flex-col gap-3 @min-[50rem]/inbox:w-72 2xl:w-80", open && "hidden @min-[50rem]/inbox:flex")} data-slot="inbox-list">
        <PageHeader className="py-0" title={t("inbox:title")} />
        <form onSubmit={(event) => { event.preventDefault(); filterBy({ search: search.trim() || null }); }}>
          <Input aria-label={t("inbox:search")} onChange={(event) => setSearch(event.target.value)} placeholder={t("inbox:search")} value={search} />
        </form>
        <ScrollRow aria-label={t("inbox:filters.label")} className="scroll-row-bleed" role="group">
          {INBOX_VIEWS.map((view) => <Button aria-pressed={filters.view === view} key={view} onClick={() => filterBy({ view: view === "all" ? null : view, channel: null })} size="sm" variant={filters.view === view ? "secondary" : "ghost"}>{t(VIEW_LABELS[view])}</Button>)}
        </ScrollRow>
        <ScrollRow aria-label={t("inbox:views.channels")} className="scroll-row-bleed" role="group">
          {channels.map((channel) => <Button aria-pressed={filters.channel === channel} key={channel} onClick={() => filterBy({ channel: filters.channel === channel ? null : channel, view: null })} size="sm" variant={filters.channel === channel ? "secondary" : "ghost"}>{getChannelLabel(channel, t)}</Button>)}
        </ScrollRow>
        {hasChoice ? (
          <Select items={[{ value: "all", label: t("inbox:filters.allAgents") }, ...agents.map((agent) => ({ value: agent.id, label: agent.name }))]} onValueChange={(value) => filterBy({ agent: !value || value === "all" ? null : String(value) })} value={filters.agentId ?? "all"}>
            <SelectTrigger aria-label={t("inbox:filters.agent")} className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent><SelectGroup><SelectItem value="all">{t("inbox:filters.allAgents")}</SelectItem>{agents.map((agent) => <SelectItem key={agent.id} value={agent.id}>{agent.name}</SelectItem>)}</SelectGroup></SelectContent>
          </Select>
        ) : null}
        <Select items={[{ value: "all", label: t("inbox:allStaff") }, ...members.map((member) => ({ value: member.id, label: member.name ?? member.email }))]} onValueChange={(value) => filterBy({ assignee: !value || value === "all" ? null : String(value) })} value={filters.assigneeId ?? "all"}>
          <SelectTrigger aria-label={t("inbox:staff")} className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent><SelectGroup><SelectItem value="all">{t("inbox:allStaff")}</SelectItem>{members.map((member) => <SelectItem key={member.id} value={member.id}>{member.name ?? member.email}</SelectItem>)}</SelectGroup></SelectContent>
        </Select>
        <div aria-busy={loading || undefined} className="-mx-1 no-scrollbar px-1 md:min-h-0 md:flex-1 md:overflow-y-auto">
          {loading ? <RowsSkeleton /> : null}
          {!loading && !items.length ? <EmptyState title={filters.channel || filters.agentId || filters.search || filters.view ? t("inbox:noMatch") : t("inbox:empty")} /> : null}
          {items.map((item) => <InboxRow href={href(openItemChange(item))} item={item} key={item.key} onOpen={() => openRow(item)} selected={item.key === open} showAgent={hasChoice} />)}
          {inbox.hasNextPage ? <Button className="w-full" loading={inbox.isFetchingNextPage} onClick={() => void inbox.fetchNextPage()} size="sm" variant="ghost">{t("inbox:loadMore")}</Button> : null}
        </div>
      </div>
      <div className={cn("min-w-0 flex-1 flex-col overflow-hidden rounded-xl border bg-background", open ? "flex" : "hidden @min-[50rem]/inbox:flex")} data-slot="inbox-detail">
        {callId || conversationId ? <InboxConversationPanel back={back} key={open ?? undefined} source={callId ? { kind: "call", id: callId } : { kind: "conversation", id: conversationId! }} />
          : loading ? <div className="m-auto p-8"><HiddenTextSkeleton className="type-body">{t("inbox:pick")}</HiddenTextSkeleton></div>
          : <div className="m-auto p-8 text-center type-body-muted">{t("inbox:pick")}</div>}
      </div>
    </section>
  );
}
