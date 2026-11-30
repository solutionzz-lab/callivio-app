"use client";

import type { ReactNode } from "react";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { useActiveBusiness } from "@/hooks/use-active-business";
import { HiddenTextSkeleton } from "@/components/loading-skeletons";
import { LiveCallDetailSurface } from "@/components/live-call-detail-surface";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/locale";
import { requestJson } from "@/lib/request-json";
import { type InboxConversationStatus, type InboxMember } from "./inbox-data";
import { ConversationThread } from "./conversation-thread";

type Source = { kind: "call" | "conversation"; id: string };
type State = {
  id: string;
  sourceKey: string;
  status: InboxConversationStatus;
  assigneeUserId: string | null;
  unreadCount: number;
  priority: "low" | "normal" | "high" | null;
  resolvedAt: string | null;
  archivedAt: string | null;
};
type InboxEvent = { id: string; kind: string; body: string | null; actorName: string | null; createdAt: string };
type CustomerContext = {
  contactId: string | null;
  contact: { id: string; name: string | null; phone: string | null; email: string | null; leadStatus: string | null } | null;
  upcomingAppointments: Array<{ id: string; startsAt: string; status: string; serviceName: string | null }>;
  pastAppointments: Array<{ id: string; startsAt: string; status: string; serviceName: string | null }>;
  callCount: number;
  conversationCount: number;
};
type Assistance = { summary: string | null; suggestedAction: string; intent: string | null };
type Summary = { total: number; byChannel: Record<string, number>; open: number; resolved: number; unassigned: number; unread: number; handovers: number; leads: number };

function sourceQuery(source: Source): string {
  return `${source.kind}Id=${encodeURIComponent(source.id)}`;
}

function PanelSkeleton() {
  return (
    <div aria-busy="true" className="flex min-h-0 flex-1 flex-col gap-4 p-4">
      <HiddenTextSkeleton className="type-body">Inbox</HiddenTextSkeleton>
      <div className="flex gap-2"><Skeleton className="h-8 w-40" /><Skeleton className="h-8 w-24" /><Skeleton className="h-8 w-24" /></div>
      <div className="flex gap-3"><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /></div>
    </div>
  );
}

function Appointments({ items, emptyLabel }: { items: CustomerContext["upcomingAppointments"]; emptyLabel: string }) {
  const { i18n } = useTranslation("inbox");
  if (!items.length) return <p className="type-body-muted">{emptyLabel}</p>;
  return (
    <ul className="flex flex-col gap-2">
      {items.map((item) => (
        <li className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-2 type-body" key={item.id}>
          <span>{item.serviceName ?? item.status}</span>
          <span className="type-caption text-muted-foreground">{formatDateTime(item.startsAt, i18n.language)}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Customer context, staff controls and the saved conversation surface. The
 * customer-visible thread and call detail stay in their existing components;
 * this panel only wraps them with collaboration data that never reaches a
 * website visitor.
 */
export function InboxConversationPanel({ source, back }: { source: Source; back?: ReactNode }) {
  const { t } = useTranslation("inbox");
  const { i18n } = useTranslation();
  const { business } = useActiveBusiness();
  const queryClient = useQueryClient();
  const businessId = business?.businessId;
  const [note, setNote] = useState("");
  const enabled = Boolean(business);

  const state = useQuery({ queryKey: ["inbox", "state", businessId, source.kind, source.id], queryFn: () => requestJson<{ state: State | null }>(`/api/inbox/state?${sourceQuery(source)}`), enabled });
  const staff = useQuery({ queryKey: ["inbox", "staff", businessId], queryFn: () => requestJson<{ members: InboxMember[] }>("/api/inbox/staff"), enabled });
  const events = useQuery({ queryKey: ["inbox", "notes", businessId, source.kind, source.id], queryFn: () => requestJson<{ events: InboxEvent[] }>(`/api/inbox/notes?${sourceQuery(source)}`), enabled });
  const context = useQuery({ queryKey: ["inbox", "context", businessId, source.kind, source.id], queryFn: () => requestJson<CustomerContext>(`/api/inbox/context?${sourceQuery(source)}`), enabled });
  const assistance = useQuery({ queryKey: ["inbox", "assistance", businessId, source.kind, source.id], queryFn: () => requestJson<Assistance>(`/api/inbox/assistance?${sourceQuery(source)}`), enabled });
  const summary = useQuery({ queryKey: ["inbox", "analytics", businessId], queryFn: () => requestJson<Summary>("/api/inbox/analytics"), enabled });

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["inbox", businessId] }),
      queryClient.invalidateQueries({ queryKey: ["inbox", "state", businessId, source.kind, source.id] }),
      queryClient.invalidateQueries({ queryKey: ["inbox", "notes", businessId, source.kind, source.id] }),
    ]);
  };
  const change = useMutation({
    mutationFn: (body: Record<string, unknown>) => requestJson("/api/inbox/state", { method: "PATCH", body: JSON.stringify({ ...body, ...source }) }),
    onSuccess: invalidate,
    onError: (error: Error) => toast.error(error.message),
  });
  const addNote = useMutation({
    mutationFn: () => requestJson("/api/inbox/notes", { method: "POST", body: JSON.stringify({ ...source, body: note.trim() }) }),
    onSuccess: async () => { setNote(""); await invalidate(); },
    onError: (error: Error) => toast.error(error.message),
  });

  if (state.isPending || staff.isPending) return <PanelSkeleton />;
  const current = state.data?.state ?? null;
  const status = current?.status ?? "open";
  const members = staff.data?.members ?? [];
  const canChange = Boolean(current);

  const select = (
    <Select
      items={[{ value: "", label: t("inbox:actions.unassign") }, ...members.map((member) => ({ value: member.id, label: member.name ?? member.email }))]}
      onValueChange={(value) => change.mutate({ assigneeUserId: value || null })}
      value={current?.assigneeUserId ?? ""}
    >
      <SelectTrigger aria-label={t("inbox:staff")} className="w-44"><SelectValue placeholder={t("inbox:allStaff")} /></SelectTrigger>
      <SelectContent><SelectGroup>
        <SelectItem value="">{t("inbox:allStaff")}</SelectItem>
        {members.map((member) => <SelectItem key={member.id} value={member.id}>{member.name ?? member.email}</SelectItem>)}
      </SelectGroup></SelectContent>
    </Select>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2">
        {back}
        <span className="rounded-md bg-muted px-2 py-1 type-caption">{t(`inbox:status.${status}`)}</span>
        {current?.unreadCount ? <span className="rounded-md bg-primary/10 px-2 py-1 type-caption text-primary">{t("inbox:unreadBadge")}</span> : null}
        {current?.priority && current.priority !== "normal" ? <span className="rounded-md bg-muted px-2 py-1 type-caption">{t(`inbox:priorityValues.${current.priority}`)}</span> : null}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {select}
          {status === "resolved" || status === "archived"
            ? <Button disabled={!canChange || change.isPending} onClick={() => change.mutate({ status: "open" })} size="sm" variant="outline">{t("inbox:actions.reopen")}</Button>
            : <Button disabled={!canChange || change.isPending} onClick={() => change.mutate({ status: "resolved" })} size="sm" variant="outline">{t("inbox:actions.resolve")}</Button>}
          {status !== "archived" ? <Button disabled={!canChange || change.isPending} onClick={() => change.mutate({ status: "archived" })} size="sm" variant="ghost">{t("inbox:actions.archive")}</Button> : null}
          <Button disabled={!canChange || change.isPending} onClick={() => change.mutate({ unread: current?.unreadCount ? "read" : "unread" })} size="sm" variant="ghost">{t(current?.unreadCount ? "inbox:actions.markRead" : "inbox:actions.markUnread")}</Button>
        </div>
      </div>
      <Tabs className="flex min-h-0 flex-1 flex-col" defaultValue="conversation">
        <TabsList className="mx-4 mt-2 w-fit">
          <TabsTrigger value="conversation">{t("inbox:tabs.conversation")}</TabsTrigger>
          <TabsTrigger value="customer">{t("inbox:tabs.customer")}</TabsTrigger>
          <TabsTrigger value="notes">{t("inbox:tabs.notes")}</TabsTrigger>
          <TabsTrigger value="insights">{t("inbox:tabs.insights")}</TabsTrigger>
          <TabsTrigger value="analytics">{t("inbox:tabs.analytics")}</TabsTrigger>
        </TabsList>
        <TabsContent className="flex min-h-0 flex-1 flex-col" value="conversation">
          {source.kind === "call"
            ? <div className="min-h-0 flex-1 overflow-y-auto p-4"><LiveCallDetailSurface callId={source.id} embedded key={source.id} /></div>
            : <ConversationThread conversationId={source.id} key={source.id} />}
        </TabsContent>
        <TabsContent className="min-h-0 flex-1 overflow-y-auto p-4" value="customer">
          {context.isPending ? <PanelSkeleton /> : context.data?.contact ? (
            <div className="flex flex-col gap-4">
              <div>
                <p className="type-item-title">{context.data.contact.name ?? t("inbox:customer.contact")}</p>
                <p className="type-body-muted">{context.data.contact.phone ?? context.data.contact.email ?? t("inbox:customer.empty")}</p>
                {context.data.contact.leadStatus ? <p className="type-body-muted">{t("inbox:customer.lead")}: {context.data.contact.leadStatus}</p> : null}
                <Link className={buttonVariants({ className: "mt-2", size: "sm", variant: "outline" })} href={`/contacts/${context.data.contact.id}`}>{t("inbox:customer.openProfile")}</Link>
              </div>
              <div><p className="type-item-title">{t("inbox:customer.history")}</p><p className="type-body-muted">{context.data.callCount} {t("inbox:customer.calls")} · {context.data.conversationCount} {t("inbox:customer.chats")}</p></div>
              <div><p className="type-item-title">{t("inbox:customer.appointments")}</p><Appointments emptyLabel={t("inbox:customer.empty")} items={context.data.upcomingAppointments} /></div>
            </div>
          ) : <EmptyState description={t("inbox:customer.empty")} title={t("inbox:customer.contact")} />}
        </TabsContent>
        <TabsContent className="min-h-0 flex-1 overflow-y-auto p-4" value="notes">
          <p className="mb-3 type-body-muted">{t("inbox:notes.staffOnly")}</p>
          {events.isPending ? <PanelSkeleton /> : events.data?.events?.length ? (
            <ol className="mb-4 flex flex-col gap-3">
              {events.data.events.map((event) => (
                <li className="rounded-lg border p-3" key={event.id}>
                  <p className="type-caption text-muted-foreground">{event.actorName ?? event.kind} · {formatDateTime(event.createdAt, i18n.language)}</p>
                  {event.body ? <p className="mt-1 whitespace-pre-wrap type-body">{event.body}</p> : <p className="mt-1 type-body">{event.kind.replaceAll("_", " ")}</p>}
                </li>
              ))}
            </ol>
          ) : <EmptyState className="mb-4" title={t("inbox:notes.empty")} />}
          <form onSubmit={(event) => { event.preventDefault(); if (note.trim()) addNote.mutate(); }}>
            <Textarea aria-label={t("inbox:actions.notePlaceholder")} maxLength={5000} onChange={(event) => setNote(event.target.value)} placeholder={t("inbox:actions.notePlaceholder")} value={note} />
            <Button className="mt-2" disabled={!note.trim() || addNote.isPending} type="submit">{t("inbox:actions.saveNote")}</Button>
          </form>
        </TabsContent>
        <TabsContent className="min-h-0 flex-1 overflow-y-auto p-4" value="insights">
          {assistance.isPending ? <PanelSkeleton /> : (
            <div className="flex flex-col gap-3">
              <p className="type-caption uppercase tracking-wide text-muted-foreground">{t("inbox:assistance.label")}</p>
              <div className="rounded-lg border bg-muted/30 p-3">
                <p className="type-item-title">{t("inbox:assistance.summary")}</p>
                <p className="type-body-muted">{assistance.data?.summary ?? t("inbox:assistance.noSummary")}</p>
              </div>
              {assistance.data?.intent ? <p className="type-body">{t("inbox:assistance.intent")}: {assistance.data.intent}</p> : null}
              <p className="type-body">{t("inbox:assistance.next")}: {assistance.data?.suggestedAction}</p>
              <p className="type-caption text-muted-foreground">{t("inbox:assistance.disclaimer")}</p>
            </div>
          )}
        </TabsContent>
        <TabsContent className="min-h-0 flex-1 overflow-y-auto p-4" value="analytics">
          {summary.isPending ? <PanelSkeleton /> : summary.data ? (
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border p-3"><dt className="type-caption text-muted-foreground">{t("inbox:analytics.total")}</dt><dd className="type-item-title">{summary.data.total}</dd></div>
              <div className="rounded-lg border p-3"><dt className="type-caption text-muted-foreground">{t("inbox:analytics.open")}</dt><dd className="type-item-title">{summary.data.open}</dd></div>
              <div className="rounded-lg border p-3"><dt className="type-caption text-muted-foreground">{t("inbox:analytics.resolved")}</dt><dd className="type-item-title">{summary.data.resolved}</dd></div>
              <div className="rounded-lg border p-3"><dt className="type-caption text-muted-foreground">{t("inbox:analytics.unassigned")}</dt><dd className="type-item-title">{summary.data.unassigned}</dd></div>
              <div className="rounded-lg border p-3"><dt className="type-caption text-muted-foreground">{t("inbox:analytics.handovers")}</dt><dd className="type-item-title">{summary.data.handovers}</dd></div>
              <div className="rounded-lg border p-3"><dt className="type-caption text-muted-foreground">{t("inbox:analytics.leads")}</dt><dd className="type-item-title">{summary.data.leads}</dd></div>
            </dl>
          ) : null}
        </TabsContent>
      </Tabs>
    </div>
  );
}
