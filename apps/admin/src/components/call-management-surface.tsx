"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { analyticsPresetRange, analyticsRangeBounds } from "@/lib/analytics-range";
import { formatDuration } from "@/lib/duration";
import { formatDateTime } from "@/lib/locale";
import { requestJson } from "@/lib/request-json";
import { useActiveBusiness } from "@/hooks/use-active-business";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ContactRowsSkeleton } from "@/components/loading-skeletons";
import { Status } from "@/components/ui/status";
import { callOutcomeVariant } from "@/lib/status-variants";

type CallRow = {
  id: string;
  providerCallId: string;
  status: string;
  transport: string;
  disposition: string | null;
  agentName: string | null;
  outcome: { kind: string } | null;
  startedAt: string;
  providerDurationSeconds: number | null;
  contactName: string | null;
  contactPhone: string | null;
  recordingState: string;
  transcriptPreview: string | null;
};
type Analytics = {
  timeZone: string;
  calls: { current: number };
  outcomes: Array<{ outcome: string; count: number }>;
  averageCallDurationSeconds: { current: number };
  totalCallSeconds: { current: number };
  series: Array<{ bucket: string; calls: number }>;
};

const TABS = ["all", "missed", "ai", "transferred", "failed", "analytics"] as const;
const CATEGORY: Record<string, string> = { missed: "missed", ai: "ai_answered", transferred: "transferred", failed: "failed" };

/** Business-scoped call history and call analytics over the existing APIs. */
export function CallManagementSurface() {
  const { i18n, t } = useTranslation("calls");
  const router = useRouter();
  const { business } = useActiveBusiness();
  const [tab, setTab] = useState<(typeof TABS)[number]>("all");
  const [preset, setPreset] = useState("last30");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [transport, setTransport] = useState("");
  const [agentId, setAgentId] = useState("");
  const [outcomeKind, setOutcomeKind] = useState("");
  const [sort, setSort] = useState("recent");
  const [pageIndex, setPageIndex] = useState(0);
  const pageSize = 10;
  const [timeZone, setTimeZone] = useState<string | undefined>();

  const bounds = useMemo(() => {
    if (preset === "custom" && customFrom && customTo) {
      return analyticsRangeBounds({ from: new Date(`${customFrom}T00:00:00`), to: new Date(`${customTo}T00:00:00`) }, timeZone);
    }
    if (preset === "today" || preset === "yesterday") return analyticsRangeBounds(analyticsPresetRange(preset, { timeZone }), timeZone);
    const days = preset === "last7" ? 7 : 30;
    const today = analyticsPresetRange("today", { timeZone }).from;
    return analyticsRangeBounds({ from: new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1)), to: today }, timeZone);
  }, [preset, customFrom, customTo, timeZone]);

  const analytics = useQuery({
    queryKey: ["call-analytics", business?.businessId, bounds.from.toISOString(), bounds.to.toISOString()],
    queryFn: () => requestJson<Analytics>(`/api/analytics?businessId=${encodeURIComponent(business!.businessId)}&from=${encodeURIComponent(bounds.from.toISOString())}&to=${encodeURIComponent(bounds.to.toISOString())}&granularity=day`),
    enabled: Boolean(business),
  });
  useEffect(() => { if (analytics.data?.timeZone) setTimeZone(analytics.data.timeZone); }, [analytics.data?.timeZone]);

  const querySuffix = useMemo(() => {
    const parts = [
      `from=${encodeURIComponent(bounds.from.toISOString())}`,
      `to=${encodeURIComponent(bounds.to.toISOString())}`,
      `limit=${pageSize}`,
      `offset=${pageIndex * pageSize}`,
    ];
    if (CATEGORY[tab]) parts.push(`category=${CATEGORY[tab]}`);
    if (search.trim()) parts.push(`search=${encodeURIComponent(search.trim())}`);
    if (status) parts.push(`status=${encodeURIComponent(status)}`);
    if (transport) parts.push(`transport=${encodeURIComponent(transport)}`);
    if (agentId) parts.push(`agentId=${encodeURIComponent(agentId)}`);
    if (outcomeKind) parts.push(`outcomeKind=${encodeURIComponent(outcomeKind)}`);
    if (sort !== "recent") parts.push(`sort=${encodeURIComponent(sort)}`);
    return parts.join("&");
  }, [bounds, tab, search, status, transport, agentId, outcomeKind, sort, pageIndex]);

  const calls = useQuery({
    queryKey: ["calls", business?.businessId, querySuffix],
    queryFn: () => requestJson<{ calls: CallRow[]; pagination: { total: number; hasNext: boolean } }>(`/api/calls?businessId=${encodeURIComponent(business!.businessId)}&${querySuffix}`),
    enabled: Boolean(business) && tab !== "analytics",
  });
  const agents = useQuery({
    queryKey: ["agents", business?.businessId],
    queryFn: () => requestJson<{ agents: Array<{ id: string; name: string }> }>(`/api/agents?businessId=${encodeURIComponent(business!.businessId)}`),
    enabled: Boolean(business),
  });
  const exportCsv = useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/calls/export?businessId=${encodeURIComponent(business!.businessId)}&${querySuffix}`, { credentials: "same-origin" });
      if (!response.ok) throw new Error(t("management.filters.exportFailed"));
      const url = URL.createObjectURL(await response.blob());
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "calls.csv";
      anchor.click();
      URL.revokeObjectURL(url);
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : t("management.filters.exportFailed")),
  });

  const outcomeCount = (name: string) => analytics.data?.outcomes.find((item) => item.outcome === name)?.count ?? 0;
  const metrics = [
    { key: "total", value: analytics.data?.calls.current ?? 0 },
    { key: "aiHandled", value: outcomeCount("completed") },
    { key: "missed", value: outcomeCount("missed") },
    { key: "transferred", value: outcomeCount("transferred") },
    { key: "failed", value: calls.data?.calls.filter((call) => call.status.includes("failed")).length ?? 0 },
    { key: "avgDuration", value: formatDuration(analytics.data?.averageCallDurationSeconds.current ?? null) },
    { key: "totalMinutes", value: Math.round((analytics.data?.totalCallSeconds.current ?? 0) / 60) },
  ];
  const rows = calls.data?.calls ?? [];
  const total = calls.data?.pagination.total ?? 0;
  const loading = calls.isLoading || analytics.isLoading;
  const categoryLabel = (outcome: CallRow["outcome"]) => outcome?.kind ? t(`management.table.${outcome.kind}`, { defaultValue: outcome.kind.replace(/_/g, " ") }) : t("management.none");
  const direction = (row: CallRow) => row.transport.includes("web") ? t("management.filters.browser") : t("management.filters.phone");

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-busy={analytics.isLoading || undefined}>
        {metrics.map((metric, index) => (
          <Card key={metric.key}><CardContent className="flex flex-col gap-1">
            <span className="type-meta">{t(`management.metrics.${metric.key}`)}</span>
            <span className="type-metric-sm">{analytics.isLoading && index === 0 ? "—" : typeof metric.value === "number" ? metric.value : metric.value || "—"}</span>
            {index === 0 && analytics.data ? <span className="type-meta">{t("management.timezone")}: {analytics.data.timeZone}</span> : null}
          </CardContent></Card>
        ))}
      </div>

      <Tabs onValueChange={(value) => { setTab(value as (typeof TABS)[number]); setPageIndex(0); }} value={tab}>
        <TabsList>
          {TABS.map((name) => <TabsTrigger key={name} value={name}>{t(`management.tabs.${name}`)}</TabsTrigger>)}
        </TabsList>
        <TabsContent className="flex flex-col gap-4" value={tab}>
          {tab === "analytics" ? null : <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <Input aria-label={t("management.filters.search")} className="w-full lg:max-w-xs" onChange={(event) => { setSearch(event.target.value); setPageIndex(0); }} placeholder={t("management.filters.search")} value={search} />
            <Select items={[{ value: "today", label: t("management.filters.today") }, { value: "yesterday", label: t("management.filters.yesterday") }, { value: "last7", label: t("management.filters.last7") }, { value: "last30", label: t("management.filters.last30") }, { value: "custom", label: t("management.filters.custom") }]} onValueChange={(value) => setPreset(typeof value === "string" ? value : "last30")} value={preset}>
              <SelectTrigger aria-label={t("management.filters.custom")} className="w-full lg:w-40"><SelectValue /></SelectTrigger>
              <SelectContent><SelectGroup>{[{ value: "today", label: t("management.filters.today") }, { value: "yesterday", label: t("management.filters.yesterday") }, { value: "last7", label: t("management.filters.last7") }, { value: "last30", label: t("management.filters.last30") }, { value: "custom", label: t("management.filters.custom") }].map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectGroup></SelectContent>
            </Select>
            {preset === "custom" ? <><Input aria-label={t("management.filters.from")} className="w-full lg:w-36" onChange={(event) => setCustomFrom(event.target.value)} type="date" value={customFrom} /><Input aria-label={t("management.filters.to")} className="w-full lg:w-36" onChange={(event) => setCustomTo(event.target.value)} type="date" value={customTo} /></> : null}
            <Select items={[{ value: "", label: t("management.filters.allStatuses") }, ...["started", "completed", "failed", "transferred", "blocked"].map((value) => ({ value, label: value }))]} onValueChange={(value) => setStatus(typeof value === "string" ? value : "")} value={status}>
              <SelectTrigger aria-label={t("management.filters.allStatuses")} className="w-full lg:w-40"><SelectValue /></SelectTrigger>
              <SelectContent><SelectGroup>{[{ value: "", label: t("management.filters.allStatuses") }, ...["started", "completed", "failed", "transferred", "blocked"].map((value) => ({ value, label: value }))].map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectGroup></SelectContent>
            </Select>
            <Select items={[{ value: "", label: t("management.filters.allDirections") }, { value: "voice", label: t("management.filters.phone") }, { value: "web_voice", label: t("management.filters.browser") }]} onValueChange={(value) => setTransport(typeof value === "string" ? value : "")} value={transport}>
              <SelectTrigger aria-label={t("management.filters.allDirections")} className="w-full lg:w-40"><SelectValue /></SelectTrigger>
              <SelectContent><SelectGroup>{[{ value: "", label: t("management.filters.allDirections") }, { value: "voice", label: t("management.filters.phone") }, { value: "web_voice", label: t("management.filters.browser") }].map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectGroup></SelectContent>
            </Select>
            <Select items={[{ value: "", label: t("management.filters.allAgents") }, ...(agents.data?.agents ?? []).map((agent) => ({ value: agent.id, label: agent.name }))]} onValueChange={(value) => setAgentId(typeof value === "string" ? value : "")} value={agentId}>
              <SelectTrigger aria-label={t("management.filters.allAgents")} className="w-full lg:w-40"><SelectValue /></SelectTrigger>
              <SelectContent><SelectGroup>{[{ value: "", label: t("management.filters.allAgents") }, ...(agents.data?.agents ?? []).map((agent) => ({ value: agent.id, label: agent.name }))].map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectGroup></SelectContent>
            </Select>
            <Select items={[{ value: "", label: t("management.filters.allOutcomes") }, ...["booked", "booking_in_progress", "message_taking", "summary", "disposition", "none"].map((value) => ({ value, label: value.replace(/_/g, " ") }))]} onValueChange={(value) => setOutcomeKind(typeof value === "string" ? value : "")} value={outcomeKind}>
              <SelectTrigger aria-label={t("management.filters.allOutcomes")} className="w-full lg:w-40"><SelectValue /></SelectTrigger>
              <SelectContent><SelectGroup>{[{ value: "", label: t("management.filters.allOutcomes") }, ...["booked", "booking_in_progress", "message_taking", "summary", "disposition", "none"].map((value) => ({ value, label: value.replace(/_/g, " ") }))].map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectGroup></SelectContent>
            </Select>
            <Select items={[{ value: "recent", label: t("management.filters.sortRecent") }, { value: "oldest", label: t("management.filters.sortOldest") }, { value: "longest", label: t("management.filters.sortLongest") }, { value: "shortest", label: t("management.filters.sortShortest") }]} onValueChange={(value) => setSort(typeof value === "string" ? value : "recent")} value={sort}>
              <SelectTrigger aria-label={t("management.filters.sort")} className="w-full lg:w-40"><SelectValue /></SelectTrigger>
              <SelectContent><SelectGroup>{[{ value: "recent", label: t("management.filters.sortRecent") }, { value: "oldest", label: t("management.filters.sortOldest") }, { value: "longest", label: t("management.filters.sortLongest") }, { value: "shortest", label: t("management.filters.sortShortest") }].map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectGroup></SelectContent>
            </Select>
            <Button className="w-full lg:w-auto" disabled={exportCsv.isPending} onClick={() => exportCsv.mutate()} variant="outline">{t("management.filters.export")}</Button>
          </div>}

          {tab === "analytics" ? <Card><CardContent className="flex flex-col gap-2">
            <h2 className="type-section-title">{t("management.analyticsTitle")}</h2>
            <p className="type-body-muted">{t("management.volumeNote")}</p>
            <div className="flex flex-wrap gap-2">{analytics.data?.series.map((point) => <div className="flex min-w-10 flex-col items-center rounded-md bg-muted px-2 py-1" key={point.bucket}><span className="type-body">{point.calls}</span><span className="type-meta">{point.bucket.slice(5)}</span></div>)}</div>
          </CardContent></Card> : <TableCard>
            <Table className="w-full table-fixed"><colgroup><col className="w-40" /><col className="w-48" /><col className="w-28" /><col className="w-36" /><col className="w-40" /><col className="w-24" /><col className="w-28" /><col className="w-32" /></colgroup>
              <TableHeader><TableRow>
                <TableHead>{t("management.table.started")}</TableHead><TableHead>{t("management.table.caller")}</TableHead><TableHead>{t("management.table.direction")}</TableHead><TableHead>{t("management.table.agent")}</TableHead><TableHead>{t("management.table.outcome")}</TableHead><TableHead>{t("management.table.duration")}</TableHead><TableHead>{t("management.table.recording")}</TableHead><TableHead>{t("management.table.transcript")}</TableHead>
              </TableRow></TableHeader>
              <TableBody aria-busy={loading || undefined}>
                {loading ? <ContactRowsSkeleton rows={Math.min(pageSize, 10)} /> : null}
                {!loading && rows.map((row) => <TableRow className="cursor-pointer" key={row.id} onClick={() => router.push(`/calls/${row.id}`)}>
                  <TableCell>{formatDateTime(row.startedAt, i18n.language, { dateStyle: "medium", timeStyle: "short" })}</TableCell>
                  <TableCell>{row.contactName ?? row.contactPhone ?? t("table.noNumber")}</TableCell>
                  <TableCell>{direction(row)}</TableCell>
                  <TableCell>{row.agentName ?? "—"}</TableCell>
                  <TableCell><Status variant={callOutcomeVariant(row.status.includes("failed") ? "failed" : row.status === "completed" ? "completed" : row.disposition?.includes("blocked") ? "blocked" : "in_progress")}>{row.outcome ? categoryLabel(row.outcome) : row.status}</Status></TableCell>
                  <TableCell>{formatDuration(row.providerDurationSeconds)}</TableCell>
                  <TableCell>{row.recordingState === "available" ? t("management.available") : row.recordingState === "pending" ? t("management.pending") : t("management.none")}</TableCell>
                  <TableCell>{row.transcriptPreview ? t("management.available") : t("management.none")}</TableCell>
                </TableRow>)}
                {!loading && !rows.length ? <TableRow><TableCell className="h-24 text-center" colSpan={8}>{t("management.empty")}</TableCell></TableRow> : null}
              </TableBody>
            </Table>
          </TableCard>}
          {tab !== "analytics" ? <div className="flex items-center justify-between gap-2">
            <span className="type-body-muted">{Math.min(pageIndex * pageSize + 1, total)}-{Math.min((pageIndex + 1) * pageSize, total)} / {total}</span>
            <div className="flex gap-2"><Button disabled={pageIndex === 0} onClick={() => setPageIndex((value) => value - 1)} size="sm" variant="outline">{t("pagination.previousPage")}</Button><Button disabled={!calls.data?.pagination.hasNext} onClick={() => setPageIndex((value) => value + 1)} size="sm" variant="outline">{t("pagination.nextPage")}</Button></div>
          </div> : null}
        </TabsContent>
      </Tabs>
    </div>
  );
}
