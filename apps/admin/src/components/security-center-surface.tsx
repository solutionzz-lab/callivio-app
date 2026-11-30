"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { AUDIT_CATEGORIES, type AuditCategory } from "@Callivio/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ContactRowsSkeleton } from "@/components/loading-skeletons";
import { useActiveBusiness } from "@/hooks/use-active-business";
import { formatDateTime } from "@/lib/locale";
import { requestJson } from "@/lib/request-json";

type AuditEvent = { id: string; eventType: string; entityType: string; entityId: string | null; actorUserId: string | null; payload: Record<string, unknown>; category: AuditCategory; createdAt: string };
type AuditResponse = { events: AuditEvent[]; pagination: { total: number; hasNext: boolean } };
type Session = { id: string; createdAt: string | null; expiresAt: string | null; userAgent: string | null; ipAddress: string | null; current: boolean };
type PrivacyRequest = { id: string; kind: string; status: string; createdAt: string };
type Retention = { enabled: boolean; categories: Array<{ category: string; days: number | null }>; note: string };

const TABS = ["overview", "activity", "audit", "sessions", "privacy"] as const;

/** Security Center built on real audit, session and privacy records. */
export function SecurityCenterSurface() {
  const { i18n, t } = useTranslation("settings");
  const s = (key: string) => t(`securityCenter.${key}`);
  const { business } = useActiveBusiness();
  const queryClient = useQueryClient();
  const businessId = business?.businessId ?? "";
  const [tab, setTab] = useState<(typeof TABS)[number]>("overview");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState("recent");
  const [pageIndex, setPageIndex] = useState(0);
  const [detail, setDetail] = useState<AuditEvent | null>(null);
  const [requestKind, setRequestKind] = useState<"export" | "delete" | null>(null);
  const pageSize = 20;

  const auditParams = () => {
    const params = new URLSearchParams({ businessId, limit: String(pageSize), offset: String(pageIndex * pageSize) });
    if (search.trim()) params.set("search", search.trim());
    if (category) params.set("category", category);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (sort !== "recent") params.set("sort", sort);
    return params.toString();
  };
  const audit = useQuery({
    queryKey: ["security-audit", businessId, search, category, from, to, sort, pageIndex],
    queryFn: () => requestJson<AuditResponse>(`/api/audit?${auditParams()}`),
    enabled: Boolean(businessId),
  });
  const sessions = useQuery({
    queryKey: ["security-sessions"],
    queryFn: () => requestJson<{ sessions: Session[] }>("/api/security/sessions"),
    enabled: Boolean(businessId) && tab === "sessions",
  });
  const team = useQuery({
    queryKey: ["team-management", businessId],
    queryFn: () => requestJson<{ summary: { totalMembers: number } }>(`/api/team?businessId=${encodeURIComponent(businessId)}`),
    enabled: Boolean(businessId) && tab === "overview",
  });
  const keys = useQuery({
    queryKey: ["api-keys", businessId],
    queryFn: () => requestJson<{ keys: Array<{ id: string }> }>(`/api/api-keys?businessId=${encodeURIComponent(businessId)}`),
    enabled: Boolean(businessId) && tab === "overview",
  });
  const privacy = useQuery({
    queryKey: ["privacy-requests", businessId],
    queryFn: () => requestJson<{ requests: PrivacyRequest[] }>(`/api/privacy/requests?businessId=${encodeURIComponent(businessId)}`),
    enabled: Boolean(businessId) && tab === "privacy",
  });
  const retention = useQuery({
    queryKey: ["security-retention"],
    queryFn: () => requestJson<Retention>("/api/security/retention"),
    enabled: Boolean(businessId) && tab === "privacy",
  });

  const revokeOther = useMutation({
    mutationFn: () => requestJson("/api/security/sessions", { method: "DELETE", body: JSON.stringify({}) }),
    onSuccess: () => { toast.success(s("sessions.revoked")); void queryClient.invalidateQueries({ queryKey: ["security-sessions"] }); },
    onError: () => toast.error(s("sessions.failed")),
  });
  const submitRequest = useMutation({
    mutationFn: (kind: "export" | "delete") => requestJson("/api/privacy/requests?businessId=" + encodeURIComponent(businessId), { method: "POST", body: JSON.stringify({ kind, metadata: { source: "security_center" } }) }),
    onSuccess: () => { setRequestKind(null); toast.success(s("privacy.submitted")); void queryClient.invalidateQueries({ queryKey: ["privacy-requests", businessId] }); },
    onError: () => toast.error(s("privacy.failed")),
  });

  const events = audit.data?.events ?? [];
  const auditTable = (rows: AuditEvent[], showControls: boolean) => (
    <div className="flex flex-col gap-3">
      {showControls ? <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <Input aria-label={s("audit.search")} className="w-full lg:max-w-xs" onChange={(event) => { setSearch(event.target.value); setPageIndex(0); }} placeholder={s("audit.search")} value={search} />
        <Select items={[{ value: "", label: s("audit.allCategories") }, ...AUDIT_CATEGORIES.map((value) => ({ value, label: value }))]} onValueChange={(value) => { setCategory(typeof value === "string" ? value : ""); setPageIndex(0); }} value={category}>
          <SelectTrigger aria-label={s("audit.allCategories")} className="w-full lg:w-44"><SelectValue /></SelectTrigger>
          <SelectContent><SelectGroup>{[{ value: "", label: s("audit.allCategories") }, ...AUDIT_CATEGORIES.map((value) => ({ value, label: value }))].map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectGroup></SelectContent>
        </Select>
        <Input aria-label={s("audit.from")} className="w-full lg:w-36" onChange={(event) => setFrom(event.target.value)} type="date" value={from} />
        <Input aria-label={s("audit.to")} className="w-full lg:w-36" onChange={(event) => setTo(event.target.value)} type="date" value={to} />
        <Select items={[{ value: "recent", label: s("audit.newest") }, { value: "oldest", label: s("audit.oldest") }]} onValueChange={(value) => setSort(typeof value === "string" ? value : "recent")} value={sort}>
          <SelectTrigger aria-label={s("audit.sort")} className="w-full lg:w-36"><SelectValue /></SelectTrigger>
          <SelectContent><SelectGroup>{[{ value: "recent", label: s("audit.newest") }, { value: "oldest", label: s("audit.oldest") }].map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectGroup></SelectContent>
        </Select>
      </div> : null}
      {audit.isError ? <Card><CardContent className="type-body text-destructive" role="alert">{s("audit.failed")}</CardContent></Card> : null}
      <div className="overflow-hidden rounded-lg border bg-card">
        {audit.isLoading ? <ContactRowsSkeleton rows={5} /> : rows.length ? rows.map((event) => <button className="flex w-full flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-left last:border-0 hover:bg-accent" key={event.id} onClick={() => setDetail(event)} type="button">
          <span className="flex flex-wrap items-center gap-2"><span className="type-body">{event.eventType}</span><span className="type-meta">{event.category}</span></span>
          <span className="type-meta">{formatDateTime(event.createdAt, i18n.language, { dateStyle: "medium", timeStyle: "short" })}</span>
        </button>) : <div className="p-3"><EmptyState title={s("audit.empty")} /></div>}
      </div>
    </div>
  );

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex flex-col gap-1"><h1 className="type-page-title">{s("title")}</h1><p className="type-body-muted">{s("description")}</p></div>
      <Tabs onValueChange={(value) => setTab(value as (typeof TABS)[number])} value={tab}>
        <TabsList>{TABS.map((name) => <TabsTrigger key={name} value={name}>{s(`tabs.${name}`)}</TabsTrigger>)}</TabsList>

        <TabsContent value="overview">
          <div className="grid gap-3 sm:grid-cols-3">
            <Card><CardContent className="flex flex-col gap-1"><span className="type-meta">{s("overview.members")}</span><span className="type-metric-sm">{team.data?.summary.totalMembers ?? "—"}</span></CardContent></Card>
            <Card><CardContent className="flex flex-col gap-1"><span className="type-meta">{s("overview.apiKeys")}</span><span className="type-metric-sm">{keys.data?.keys.length ?? "—"}</span></CardContent></Card>
            <Card><CardContent className="flex flex-col gap-1"><span className="type-meta">{s("overview.recentEvents")}</span><span className="type-metric-sm">{audit.data?.pagination.total ?? "—"}</span></CardContent></Card>
          </div>
          <Card><CardContent className="flex flex-col gap-2"><span className="type-item-title">{s("overview.recommendations")}</span><p className="type-body">{s("overview.passkeys")}: {s("overview.mfaNote")}</p><p className="type-body">{s("overview.apiKeys")}: {s("overview.apiKeysNote")}</p><p className="type-body">{s("overview.passwordNote")}</p></CardContent></Card>
          {auditTable(events.slice(0, 5), false)}
        </TabsContent>

        <TabsContent value="activity">{auditTable(events, true)}</TabsContent>

        <TabsContent value="audit">
          {auditTable(events, true)}
          <div className="flex items-center justify-between gap-2"><span className="type-body-muted">{audit.data?.pagination.total ?? 0}</span><div className="flex gap-2"><Button disabled={pageIndex === 0} onClick={() => setPageIndex((value) => value - 1)} size="sm" variant="outline">‹</Button><Button disabled={!audit.data?.pagination.hasNext} onClick={() => setPageIndex((value) => value + 1)} size="sm" variant="outline">›</Button></div></div>
        </TabsContent>

        <TabsContent value="sessions">
          <Card><CardContent className="flex flex-col gap-3">
            <p className="type-body-muted">{s("sessions.description")}</p>
            {sessions.data?.sessions.map((session) => <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2" key={session.id}>
              <div className="flex flex-col"><span className="type-body">{session.current ? s("sessions.current") : session.id.slice(0, 12)}</span><span className="type-meta">{session.createdAt ? formatDateTime(session.createdAt, i18n.language, { dateStyle: "medium", timeStyle: "short" }) : "—"} · {session.userAgent ?? "—"}</span></div>
            </div>)}
            {!sessions.data?.sessions.length ? <EmptyState title={s("sessions.empty")} /> : null}
            <Button className="self-start" disabled={revokeOther.isPending} onClick={() => revokeOther.mutate()}>{s("sessions.revokeOther")}</Button>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="privacy">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card><CardContent className="flex flex-col gap-3"><span className="type-item-title">{s("privacy.title")}</span><p className="type-body-muted">{s("privacy.description")}</p><div className="flex flex-wrap gap-2"><Button onClick={() => setRequestKind("export")}>{s("privacy.export")}</Button><Button onClick={() => setRequestKind("delete")} variant="destructive">{s("privacy.delete")}</Button></div></CardContent></Card>
            <Card><CardContent className="flex flex-col gap-2"><span className="type-item-title">{s("privacy.retention")}</span><p className="type-body-muted">{s("privacy.retentionNote")}</p>{retention.data?.categories.map((item) => <div className="flex justify-between" key={item.category}><span className="type-body">{item.category}</span><span className="type-body">{item.days ?? s("privacy.notConfigured")}</span></div>)}<span className="type-meta">{retention.data?.enabled ? s("privacy.enabled") : s("privacy.disabled")}</span></CardContent></Card>
          </div>
          <Card><CardContent className="flex flex-col gap-2"><span className="type-item-title">{s("privacy.history")}</span>{privacy.data?.requests.map((request) => <div className="flex justify-between" key={request.id}><span className="type-body">{s(`privacy.kind${request.kind === "export" ? "Export" : "Delete"}`)}</span><span className="type-meta">{request.status} · {formatDateTime(request.createdAt, i18n.language, { dateStyle: "medium" })}</span></div>)}{!privacy.data?.requests.length ? <EmptyState title={s("privacy.history")} /> : null}</CardContent></Card>
        </TabsContent>
      </Tabs>

      <Dialog onOpenChange={(open) => { if (!open) setDetail(null); }} open={Boolean(detail)}>
        <DialogContent><DialogHeader><DialogTitle>{detail?.eventType ?? s("audit.details")}</DialogTitle></DialogHeader><div className="flex flex-col gap-2"><span className="type-body">{detail?.category}</span><span className="type-body">{detail?.entityType}{detail?.entityId ? ` · ${detail.entityId}` : ""}</span><pre className="overflow-x-auto rounded-md bg-muted p-3 type-body">{JSON.stringify(detail?.payload ?? {}, null, 2)}</pre></div></DialogContent>
      </Dialog>
      <Dialog onOpenChange={(open) => { if (!open) setRequestKind(null); }} open={Boolean(requestKind)}>
        <DialogContent size="sm"><DialogHeader><DialogTitle>{requestKind === "delete" ? s("privacy.delete") : s("privacy.export")}</DialogTitle></DialogHeader><p className="type-body-muted">{s("privacy.description")}</p><div className="flex gap-2"><Button disabled={submitRequest.isPending} onClick={() => requestKind && submitRequest.mutate(requestKind)}>{s("privacy.submitted")}</Button><Button onClick={() => setRequestKind(null)} variant="ghost">{s("audit.close")}</Button></div></DialogContent>
      </Dialog>
    </div>
  );
}
