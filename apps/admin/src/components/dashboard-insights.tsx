"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useAgents } from "@/hooks/use-agents";
import { useActiveBusiness } from "@/hooks/use-active-business";
import { analyticsPresetRange, analyticsRangeBounds, businessToday } from "@/lib/analytics-range";
import { intlLocale } from "@/lib/locale";
import { cn } from "@/lib/utils";

type Preset = "today" | "yesterday" | "last7" | "last30" | "thisMonth";

type AnalyticsPayload = {
  calls: { current: number; previous: number };
  appointments: { current: number; previous: number };
  averageCallDurationSeconds: { current: number; previous: number };
  outcomes: Array<{ outcome: "completed" | "transferred" | "live" | "missed"; count: number }>;
  timeZone: string;
};

type UsagePayload = {
  periodKey: string;
  resetsAt: string;
  voiceSeconds: { used: number; included: number | null; blocked: boolean };
};

type PhoneLine = { e164: string };

function boundsFor(preset: Preset, timeZone: string | null | undefined) {
  if (preset === "today" || preset === "yesterday" || preset === "thisMonth") {
    return analyticsRangeBounds(analyticsPresetRange(preset, { timeZone }), timeZone);
  }
  const today = businessToday(timeZone);
  const days = preset === "last7" ? 7 : 30;
  return analyticsRangeBounds({
    from: new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1)),
    to: today,
  }, timeZone);
}

function minutes(seconds: number, language: string): string {
  return new Intl.NumberFormat(intlLocale(language), { maximumFractionDigits: 0 }).format(seconds / 60);
}

function duration(seconds: number, language: string): string {
  const rounded = Math.max(0, Math.round(seconds));
  if (rounded < 60) return `${rounded}s`;
  return new Intl.NumberFormat(intlLocale(language), { maximumFractionDigits: 0 }).format(rounded / 60) + " min";
}

/**
 * The CALLIVIO overview header, KPIs, outcome breakdown, usage card, AI status
 * and quick actions. Every number comes from existing tenant-scoped APIs;
 * unavailable metrics show an honest dash instead of a fabricated zero.
 */
export function DashboardInsights({ phoneLines, lastCallAt }: { phoneLines: PhoneLine[]; lastCallAt: string | null | undefined }) {
  const { business } = useActiveBusiness();
  const { agents, primary } = useAgents();
  const timeZone = business?.timezone ?? "UTC";
  return <InsightsBody businessId={business?.businessId} timeZone={timeZone} businessName={business?.name} phoneLines={phoneLines} lastCallAt={lastCallAt} agentId={primary?.id ?? agents[0]?.id} agentName={primary?.name ?? agents[0]?.name} agentPaused={primary?.paused ?? agents[0]?.paused} hasWidget={(primary?.widgetKeys ?? agents[0]?.widgetKeys ?? 0) > 0} />;
}

function InsightsBody({ businessId, timeZone, businessName, phoneLines, lastCallAt, agentId, agentName, agentPaused, hasWidget }: {
  businessId: string | undefined;
  timeZone: string;
  businessName: string | undefined;
  phoneLines: PhoneLine[];
  lastCallAt: string | null | undefined;
  agentId: string | undefined;
  agentName: string | undefined;
  agentPaused: boolean | undefined;
  hasWidget: boolean | undefined;
}) {
  const { t, i18n } = useTranslation("dashboard");
  const [preset, setPreset] = useState<Preset>("last30");
  const bounds = useMemo(() => boundsFor(preset, timeZone), [preset, timeZone]);
  const analytics = useQuery<AnalyticsPayload>({
    queryKey: ["dashboard-analytics", businessId, timeZone, preset],
    enabled: Boolean(businessId),
    queryFn: async () => {
      const params = new URLSearchParams({ from: bounds.from.toISOString(), to: bounds.to.toISOString(), granularity: "day" });
      const response = await fetch(`/api/analytics?${params}`, { credentials: "include" });
      if (!response.ok) throw new Error("Analytics unavailable");
      return await response.json() as AnalyticsPayload;
    },
  });
  const usage = useQuery<UsagePayload>({
    queryKey: ["dashboard-usage", businessId],
    enabled: Boolean(businessId),
    queryFn: async () => {
      const response = await fetch("/api/usage", { credentials: "include" });
      if (!response.ok) throw new Error("Usage unavailable");
      return await response.json() as UsagePayload;
    },
  });
  const session = useQuery<{ user?: { name?: string | null } | null }>({
    queryKey: ["dashboard-session-user"],
    queryFn: async () => {
      const response = await fetch("/api/auth/get-session", { credentials: "include" });
      if (!response.ok) return {};
      return await response.json() as { user?: { name?: string | null } | null };
    },
  });

  const data = analytics.data;
  const outcome = (name: "completed" | "transferred" | "live" | "missed") => data?.outcomes.find((row) => row.outcome === name)?.count;
  const label = (key: string) => t(`home.insights.${key}`) as string;
  const greetingName = session.data?.user?.name?.trim().split(/\s+/)[0];
  const configured = Boolean(agentName) && !agentPaused && (phoneLines.length > 0 || hasWidget);
  const statusKey = !agentName || phoneLines.length === 0 && !hasWidget ? "setupRequired" : configured ? "active" : "setupRequired";
  const presetOptions: Array<{ value: Preset; labelKey: string }> = [
    { value: "today", labelKey: "today" },
    { value: "yesterday", labelKey: "yesterday" },
    { value: "last7", labelKey: "last7" },
    { value: "last30", labelKey: "last30" },
    { value: "thisMonth", labelKey: "thisMonth" },
  ];
  const kpis: Array<{ key: string; value: string; href?: string }> = [
    { key: "totalCalls", value: data ? String(data.calls.current) : "—", href: "/inbox" },
    { key: "aiAnswered", value: data && outcome("completed") !== undefined ? String(outcome("completed")) : "—", href: "/inbox" },
    { key: "missed", value: data && outcome("missed") !== undefined ? String(outcome("missed")) : "—", href: "/inbox" },
    { key: "uniqueCallers", value: "—" },
    { key: "appointmentsBooked", value: data ? String(data.appointments.current) : "—", href: "/appointments?view=list" },
    { key: "averageDuration", value: data ? duration(data.averageCallDurationSeconds.current, i18n.language) : "—" },
    { key: "aiUsage", value: usage.data ? minutes(usage.data.voiceSeconds.used, i18n.language) : "—", href: "/workspace/usage" },
    { key: "leads", value: "—" },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="type-section-title">{t("home.insights.greeting", { name: greetingName ? `, ${greetingName}` : "" })}</h2>
          <p className="type-body-muted">
            {businessName ?? ""}
            <span aria-hidden="true"> · </span>
            {timeZone}
          </p>
        </div>
        <div className="w-full sm:w-52">
          <label className="sr-only" htmlFor="dashboard-range">{label("dateRange")}</label>
          <Select items={presetOptions.map((option) => ({ value: option.value, label: label(option.labelKey) }))} onValueChange={(value) => setPreset((value as Preset) ?? "last30")} value={preset}>
            <SelectTrigger id="dashboard-range" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent><SelectGroup>{presetOptions.map((option) => <SelectItem key={option.value} value={option.value}>{label(option.labelKey)}</SelectItem>)}</SelectGroup></SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {analytics.isLoading || usage.isLoading ? Array.from({ length: 8 }).map((_, index) => <Card key={index} aria-busy="true"><CardContent className="flex flex-col gap-3"><Skeleton className="h-4 w-24" /><Skeleton className="h-8 w-16" /></CardContent></Card>) : kpis.map((kpi) => {
          const unavailable = kpi.value === "—";
          const content = <CardContent className="flex flex-col gap-2">
            <span className="type-label text-muted-foreground" title={unavailable && (kpi.key === "uniqueCallers" || kpi.key === "leads") ? label("notTracked") : label(`${kpi.key}Tooltip`)}>{label(kpi.key)}</span>
            <span className={cn("type-metric-sm", unavailable && "text-muted-foreground")}>{kpi.value}</span>
          </CardContent>;
          return kpi.href ? <Link className="rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring" href={kpi.href} key={kpi.key}><Card className="h-full transition-colors hover:bg-muted/40">{content}</Card></Link> : <Card className="h-full" key={kpi.key}>{content}</Card>;
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>{label("aiStatus")}</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-3 type-body-muted">
            <div className="flex items-center justify-between gap-3"><span>{label("agent")}</span><span className="type-item-title text-foreground">{agentName ?? "—"}</span></div>
            <div className="flex items-center justify-between gap-3"><span>{label("number")}</span><span className="type-item-title text-foreground">{phoneLines[0]?.e164 ?? "—"}</span></div>
            <div className="flex items-center justify-between gap-3"><span>{label("lastCall")}</span><span className="type-item-title text-foreground">{lastCallAt ? new Intl.DateTimeFormat(intlLocale(i18n.language), { dateStyle: "medium", timeStyle: "short" }).format(new Date(lastCallAt)) : label("noLastCall")}</span></div>
            <div className="flex flex-wrap gap-2 pt-1">
              <Badge variant={statusKey === "active" ? "secondary" : "outline"}>{label(statusKey)}</Badge>
              {agentId ? <Link className="type-body font-medium text-primary underline-offset-4 hover:underline" href={`/agents/${agentId}`}>{label("configureAi")}</Link> : <Link className="type-body font-medium text-primary underline-offset-4 hover:underline" href="/agents">{label("configureAi")}</Link>}
              <Link className="type-body font-medium text-primary underline-offset-4 hover:underline" href="/agents/primary">{label("managePhone")}</Link>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle title={label("outcomesTooltip")}>{label("outcomesTitle")}</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-3">
            {analytics.isLoading ? Array.from({ length: 4 }).map((_, index) => <Skeleton className="h-5 w-full" key={index} />) : data ? (["completed", "transferred", "live", "missed"] as const).map((outcomeKey) => {
              const count = outcome(outcomeKey) ?? 0;
              const percent = data.calls.current ? Math.round((count / data.calls.current) * 100) : 0;
              return <div className="flex flex-col gap-1" key={outcomeKey}>
                <div className="flex items-center justify-between type-body-muted"><span>{outcomeKey}</span><span className="tabular-nums">{count}</span></div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted"><div className={cn("h-full rounded-full", outcomeKey === "missed" ? "bg-destructive" : outcomeKey === "transferred" ? "bg-secondary" : "bg-primary")} style={{ width: `${percent}%` }} /></div>
              </div>;
            }) : <p className="type-body-muted">—</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>{label("usageTitle")}</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-3">
            {usage.isLoading ? <><Skeleton className="h-5 w-24" /><Skeleton className="h-2 w-full rounded-full" /></> : usage.data ? <>
              <div className="flex items-center justify-between type-body-muted"><span>{label("used")}</span><span className="type-item-title text-foreground">{minutes(usage.data.voiceSeconds.used, i18n.language)} {label("minutes")}</span></div>
              <div className="flex items-center justify-between type-body-muted"><span>{label("included")}</span><span className="type-item-title text-foreground">{usage.data.voiceSeconds.included === null ? "—" : minutes(usage.data.voiceSeconds.included, i18n.language)}</span></div>
              <div className="flex items-center justify-between type-body-muted"><span>{label("remaining")}</span><span className="type-item-title text-foreground">{usage.data.voiceSeconds.included === null ? "—" : minutes(Math.max(0, usage.data.voiceSeconds.included - usage.data.voiceSeconds.used), i18n.language)}</span></div>
              <div className="flex items-center gap-2">
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div className={cn("h-full rounded-full", usage.data.voiceSeconds.blocked || (usage.data.voiceSeconds.included && usage.data.voiceSeconds.used / usage.data.voiceSeconds.included >= 0.8) ? "bg-destructive" : "bg-primary")} style={{ width: `${usage.data.voiceSeconds.included ? Math.min(100, Math.round((usage.data.voiceSeconds.used / usage.data.voiceSeconds.included) * 100)) : 0}%` }} />
                </div>
                {usage.data.voiceSeconds.included ? <Badge variant={usage.data.voiceSeconds.blocked ? "destructive" : "secondary"}>{Math.round((usage.data.voiceSeconds.used / usage.data.voiceSeconds.included) * 100)}%</Badge> : null}
              </div>
              <p className="type-caption text-muted-foreground">{label("billingSeparate")}</p>
              <Link className="type-body font-medium text-primary underline-offset-4 hover:underline" href="/workspace/usage">{label("viewUsage")}</Link>
            </> : <p className="type-body-muted">—</p>}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>{label("quickTitle")}</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {([
            ["configureAi", agentId ? `/agents/${agentId}` : "/agents"],
            ["managePhone", "/agents/primary"],
            ["viewCalls", "/inbox"],
            ["addFaq", "/business/knowledge"],
            ["viewAppointments", "/appointments?view=list"],
            ["installWidget", "/agents/primary"],
            ["inviteTeam", "/workspace/team"],
          ] as Array<[string, string]>).map(([key, href]) => <Link className="rounded-full border border-border px-3 py-1.5 type-body font-medium text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring" href={href} key={key}>{label(key)}</Link>)}
        </CardContent>
      </Card>
    </div>
  );
}
