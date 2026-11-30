"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { analyticsPresetRange, analyticsRangeBounds, type AnalyticsPreset } from "@/lib/analytics-range";
import { formatDuration } from "@/lib/duration";
import { formatDateTime } from "@/lib/locale";
import { requestJson } from "@/lib/request-json";
import { useActiveBusiness } from "@/hooks/use-active-business";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DashboardInsights } from "@/components/dashboard-insights";
import { LiveAnalyticsSurface } from "@/components/live-analytics-surface";
import { ContactRowsSkeleton } from "@/components/loading-skeletons";

type Analytics = {
  timeZone: string;
  calls: { current: number; previous: number };
  appointments: { current: number; previous: number };
  averageCallDurationSeconds: { current: number; previous: number };
  totalCallSeconds: { current: number; previous: number };
  outcomes: Array<{ outcome: string; count: number }>;
  agents?: Array<{ id: string; name: string; archived?: boolean; calls: number; chats: number }>;
  series: Array<{ bucket: string; calls: number; appointments: number }>;
};
type BusinessMetrics = {
  contacts: { total: number; newInPeriod: number; returning: number };
  leadStages: Array<{ stage: string; count: number }>;
  appointmentsByStatus: Array<{ status: string; count: number }>;
  appointmentsByService: Array<{ name: string; category: string | null; count: number }>;
  bookingSources: Array<{ source: string | null; count: number }>;
};
type CallRow = { id: string; startedAt: string; contactName: string | null; contactPhone: string | null; status: string; providerDurationSeconds: number | null; agentName: string | null };
type AppointmentRow = { id: string; startsAt: string; status: string; serviceName: string; staffName: string | null };
type ContactRow = { id: string; name: string | null; phone: string | null; email: string | null; leadStatus: string | null; createdAt: string };

const TABS = ["overview", "calls", "ai", "appointments", "customers", "services", "usage", "insights", "reports"] as const;
const PRESETS: AnalyticsPreset[] = ["today", "yesterday", "last7", "last30", "last90", "thisMonth", "lastMonth", "custom"];
const REPORTS = ["calls", "missed_calls", "ai_performance", "appointments", "customers"] as const;
type ReportType = (typeof REPORTS)[number];

/** Analytics hub built on the existing /api/analytics plus one small business-metrics query. */
export function AnalyticsHubSurface() {
  const { i18n, t } = useTranslation("dashboard");
  const { business } = useActiveBusiness();
  const [tab, setTab] = useState<(typeof TABS)[number]>("overview");
  const [preset, setPreset] = useState<AnalyticsPreset>("last30");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [reportType, setReportType] = useState<ReportType>("calls");
  const [serviceFilter, setServiceFilter] = useState("");

  const range = useMemo(() => {
    const timeZone = business?.timezone;
    if (preset === "custom" && customFrom && customTo) return analyticsRangeBounds({ from: new Date(`${customFrom}T00:00:00`), to: new Date(`${customTo}T00:00:00`) }, timeZone);
    return analyticsRangeBounds(analyticsPresetRange(preset, { timeZone }), timeZone);
  }, [preset, customFrom, customTo, business?.timezone]);
  const fromISO = range.from.toISOString();
  const toISO = range.to.toISOString();

  const analytics = useQuery({
    queryKey: ["analytics", business?.businessId, fromISO, toISO],
    queryFn: () => requestJson<Analytics>(`/api/analytics?businessId=${encodeURIComponent(business!.businessId)}&from=${encodeURIComponent(fromISO)}&to=${encodeURIComponent(toISO)}&granularity=day`),
    enabled: Boolean(business),
  });
  const metrics = useQuery({
    queryKey: ["analytics-business", business?.businessId, fromISO, toISO],
    queryFn: () => requestJson<BusinessMetrics>(`/api/analytics/business?businessId=${encodeURIComponent(business!.businessId)}&from=${encodeURIComponent(fromISO)}&to=${encodeURIComponent(toISO)}`),
    enabled: Boolean(business),
  });
  const callPreview = useQuery({
    queryKey: ["analytics-report-calls", business?.businessId, fromISO, toISO, reportType],
    queryFn: () => requestJson<{ calls: CallRow[] }>(`/api/calls?businessId=${encodeURIComponent(business!.businessId)}&from=${encodeURIComponent(fromISO)}&to=${encodeURIComponent(toISO)}&limit=20${reportType === "missed_calls" ? "&category=missed" : reportType === "ai_performance" ? "&category=ai_answered" : ""}`),
    enabled: Boolean(business) && ["calls", "missed_calls", "ai_performance"].includes(reportType),
  });
  const appointmentPreview = useQuery({
    queryKey: ["analytics-report-appointments", business?.businessId, fromISO, toISO],
    queryFn: () => requestJson<{ appointments: AppointmentRow[] }>(`/api/appointments?businessId=${encodeURIComponent(business!.businessId)}&from=${encodeURIComponent(fromISO)}&to=${encodeURIComponent(toISO)}`),
    enabled: Boolean(business) && reportType === "appointments",
  });
  const contactPreview = useQuery({
    queryKey: ["analytics-report-customers", business?.businessId, fromISO, toISO],
    queryFn: () => requestJson<{ contacts: ContactRow[] }>(`/api/contacts?businessId=${encodeURIComponent(business!.businessId)}&from=${encodeURIComponent(fromISO)}&to=${encodeURIComponent(toISO)}&limit=20`),
    enabled: Boolean(business) && reportType === "customers",
  });

  const outcome = (name: string) => analytics.data?.outcomes.find((item) => item.outcome === name)?.count ?? 0;
  const kpis = [
    { key: "totalCalls", value: analytics.data?.calls.current ?? 0 },
    { key: "answered", value: outcome("completed") },
    { key: "missed", value: outcome("missed") },
    { key: "transferred", value: outcome("transferred") },
    { key: "avgDuration", value: analytics.data ? formatDuration(analytics.data.averageCallDurationSeconds.current) : "—" },
    { key: "totalMinutes", value: analytics.data ? Math.round(analytics.data.totalCallSeconds.current / 60) : 0 },
  ];
  const previewRows: Array<Record<string, unknown>> = reportType === "appointments" ? (appointmentPreview.data?.appointments ?? []) : reportType === "customers" ? (contactPreview.data?.contacts ?? []) : (callPreview.data?.calls ?? []);
  const reportLoading = callPreview.isLoading || appointmentPreview.isLoading || contactPreview.isLoading;
  const exportUrl = `/api/analytics/export?businessId=${encodeURIComponent(business?.businessId ?? "")}&reportType=${reportType}&from=${encodeURIComponent(fromISO)}&to=${encodeURIComponent(toISO)}&timezone=${encodeURIComponent(analytics.data?.timeZone ?? business?.timezone ?? "UTC")}`;

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex flex-col gap-1"><h1 className="type-page-title">{t("analyticsHub.title")}</h1><p className="type-body-muted">{t("analyticsHub.description")}</p></div>
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <Select items={PRESETS.map((value) => ({ value, label: t(`analyticsHub.date.${value === "lastMonth" ? "previousMonth" : value}`) }))} onValueChange={(value) => setPreset((value as AnalyticsPreset) ?? "last30")} value={preset}>
          <SelectTrigger aria-label={t("analyticsHub.date.custom")} className="w-full lg:w-48"><SelectValue /></SelectTrigger>
          <SelectContent><SelectGroup>{PRESETS.map((value) => <SelectItem key={value} value={value}>{t(`analyticsHub.date.${value === "lastMonth" ? "previousMonth" : value}`)}</SelectItem>)}</SelectGroup></SelectContent>
        </Select>
        {preset === "custom" ? <><Input aria-label={t("analyticsHub.date.from")} className="w-full lg:w-40" onChange={(event) => setCustomFrom(event.target.value)} type="date" value={customFrom} /><Input aria-label={t("analyticsHub.date.to")} className="w-full lg:w-40" onChange={(event) => setCustomTo(event.target.value)} type="date" value={customTo} /></> : null}
        <span className="type-body-muted">{t("analyticsHub.date.timezone")}: {analytics.data?.timeZone ?? "—"}</span>
      </div>

      <Tabs onValueChange={(value) => setTab(value as (typeof TABS)[number])} value={tab}>
        <TabsList>
          {TABS.map((name) => <TabsTrigger key={name} value={name}>{t(`analyticsHub.tabs.${name}`)}</TabsTrigger>)}
        </TabsList>

        <TabsContent value="overview"><div className="flex flex-col gap-4"><LiveAnalyticsSurface /></div></TabsContent>

        <TabsContent value="calls">
          <div className="flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{kpis.map((kpi) => <Card key={kpi.key}><CardContent className="flex flex-col gap-1"><span className="type-meta">{t(`analyticsHub.metrics.${kpi.key}`)}</span><span className="type-metric-sm">{kpi.value}</span></CardContent></Card>)}</div>
            <Card><CardContent className="flex flex-col gap-2"><span className="type-item-title">{t("analyticsHub.metrics.byStatus")}</span>{analytics.data?.outcomes.map((item) => <div className="flex justify-between" key={item.outcome}><span className="type-body">{item.outcome}</span><span className="type-body">{item.count}</span></div>)}</CardContent></Card>
            <Card><CardContent className="flex flex-col gap-2"><span className="type-item-title">{t("analyticsHub.date.last30")}</span><div className="flex flex-wrap gap-1">{analytics.data?.series.map((point) => <div className="rounded bg-muted px-2 py-1 type-meta" key={point.bucket}>{point.bucket.slice(5)}: {point.calls}</div>)}</div></CardContent></Card>
            <p className="type-body-muted">{t("analyticsHub.notes.callDefinition")}</p>
          </div>
        </TabsContent>

        <TabsContent value="ai">
          <Card><CardContent className="flex flex-col gap-3">
            <span className="type-item-title">{t("analyticsHub.tabs.ai")}</span>
            {(analytics.data?.agents ?? []).map((agent) => <div className="flex flex-wrap justify-between gap-2 rounded-md border px-3 py-2" key={agent.id}><span className="type-body">{agent.name}{agent.archived ? " (archived)" : ""}</span><span className="type-body">{t("analyticsHub.metrics.callsHandled")}: {agent.calls}</span></div>)}
            {!analytics.data?.agents?.length ? <EmptyState title={t("analyticsHub.tabs.ai")} /> : null}
            <p className="type-body-muted">{t("analyticsHub.metrics.failNote")}</p>
            <p className="type-body-muted">{t("analyticsHub.notes.conversionNote")}</p>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="appointments">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card><CardContent className="flex flex-col gap-2"><span className="type-item-title">{t("analyticsHub.metrics.byStatus")}</span>{metrics.data?.appointmentsByStatus.map((row) => <div className="flex justify-between" key={row.status}><span className="type-body">{row.status}</span><span className="type-body">{row.count}</span></div>)}</CardContent></Card>
            <Card><CardContent className="flex flex-col gap-2"><span className="type-item-title">{t("analyticsHub.metrics.bookingSources")}</span>{metrics.data?.bookingSources.map((row) => <div className="flex justify-between" key={row.source ?? "none"}><span className="type-body">{row.source ?? "—"}</span><span className="type-body">{row.count}</span></div>)}</CardContent></Card>
          </div>
          <p className="type-body-muted">{t("analyticsHub.notes.noRevenue")}</p>
        </TabsContent>

        <TabsContent value="customers">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card><CardContent className="flex flex-col gap-2">{(["total", "newInPeriod", "returning"] as const).map((key) => <div className="flex justify-between" key={key}><span className="type-body">{t(`analyticsHub.metrics.${key === "total" ? "contacts" : key === "newInPeriod" ? "newContacts" : "returning"}`)}</span><span className="type-body">{key === "total" ? metrics.data?.contacts.total : key === "newInPeriod" ? metrics.data?.contacts.newInPeriod : metrics.data?.contacts.returning}</span></div>)}</CardContent></Card>
            <Card><CardContent className="flex flex-col gap-2"><span className="type-item-title">{t("analyticsHub.metrics.leadStages")}</span>{metrics.data?.leadStages.map((row) => <div className="flex justify-between" key={row.stage}><span className="type-body">{row.stage}</span><span className="type-body">{row.count}</span></div>)}</CardContent></Card>
          </div>
        </TabsContent>

        <TabsContent value="services">
          <Card><CardContent className="flex flex-col gap-2">
            <Select items={[{ value: "", label: t("analyticsHub.tabs.services") }, ...Array.from(new Set((metrics.data?.appointmentsByService ?? []).map((row) => row.category ?? "uncategorized"))).map((value) => ({ value, label: value }))]} onValueChange={(value) => setServiceFilter(typeof value === "string" ? value : "")} value={serviceFilter}>
              <SelectTrigger className="w-full sm:w-56"><SelectValue /></SelectTrigger>
              <SelectContent><SelectGroup>{[{ value: "", label: t("analyticsHub.tabs.services") }, ...Array.from(new Set((metrics.data?.appointmentsByService ?? []).map((row) => row.category ?? "uncategorized"))).map((value) => ({ value, label: value }))].map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectGroup></SelectContent>
            </Select>
            {(metrics.data?.appointmentsByService ?? []).filter((row) => !serviceFilter || (row.category ?? "uncategorized") === serviceFilter).map((row) => <div className="flex justify-between" key={row.name}><span className="type-body">{row.name}</span><span className="type-body">{row.count}</span></div>)}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="usage">
          <Card><CardContent className="flex flex-col gap-2">
            <div className="flex flex-wrap justify-between gap-2"><span className="type-body">{t("analyticsHub.metrics.totalMinutes")}</span><span className="type-body">{analytics.data ? Math.round(analytics.data.totalCallSeconds.current / 60) : "—"}</span></div>
            <div className="flex flex-wrap justify-between gap-2"><span className="type-body">{t("analyticsHub.metrics.avgDuration")}</span><span className="type-body">{analytics.data ? formatDuration(analytics.data.averageCallDurationSeconds.current) : "—"}</span></div>
            <p className="type-body-muted">{t("analyticsHub.notes.usageNote")}</p>
            <Button className="self-start" nativeButton={false} render={<Link href="/workspace/usage" />} variant="outline">{t("analyticsHub.tabs.usage")}</Button>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="insights"><DashboardInsights lastCallAt={undefined} phoneLines={[]} /></TabsContent>

        <TabsContent value="reports">
          <Card><CardContent className="flex flex-col gap-3">
            <span className="type-item-title">{t("analyticsHub.reports.title")}</span>
            <p className="type-body-muted">{t("analyticsHub.reports.description")}</p>
            <div className="flex flex-wrap gap-2">
              <Select items={REPORTS.map((value) => ({ value, label: t(`analyticsHub.reports.types.${value}`) }))} onValueChange={(value) => setReportType((value as ReportType) ?? "calls")} value={reportType}>
                <SelectTrigger aria-label={t("analyticsHub.reports.type")} className="w-full sm:w-56"><SelectValue /></SelectTrigger>
                <SelectContent><SelectGroup>{REPORTS.map((value) => <SelectItem key={value} value={value}>{t(`analyticsHub.reports.types.${value}`)}</SelectItem>)}</SelectGroup></SelectContent>
              </Select>
              <a download href={exportUrl}><Button type="button" variant="default">{t("analyticsHub.reports.export")}</Button></a>
            </div>
            <p className="type-body-muted">{t("analyticsHub.reports.timezoneNote")}</p>
            <div className="rounded-md border"><div className="border-b px-3 py-2 type-meta">{t("analyticsHub.reports.preview")} · {t("analyticsHub.reports.count")}: {previewRows.length}</div>
              {reportLoading ? <ContactRowsSkeleton rows={3} /> : previewRows.length ? previewRows.slice(0, 10).map((row, index) => <div className="flex flex-wrap gap-3 border-b px-3 py-2 type-body" key={String(row.id ?? index)}>{Object.values(row).slice(0, 5).map((value, cellIndex) => <span className="truncate" key={cellIndex}>{value instanceof Date ? formatDateTime(value.toISOString(), i18n.language, { dateStyle: "medium" }) : String(value ?? "—")}</span>)}</div>) : <div className="p-3"><EmptyState title={t("analyticsHub.reports.empty")} /></div>}
            </div>
          </CardContent></Card>
        </TabsContent>
        {TABS.filter((name) => name !== tab).map((name) => <TabsContent key={name} value={name} />)}
      </Tabs>
    </div>
  );
}
