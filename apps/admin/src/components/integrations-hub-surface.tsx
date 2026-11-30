"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { IntegrationCardSkeleton } from "@/components/loading-skeletons";
import { useActiveBusiness } from "@/hooks/use-active-business";
import { formatDateTime } from "@/lib/locale";
import { requestJson } from "@/lib/request-json";

type IntegrationsResponse = {
  integrations: Array<{ name: string; account: string; status: string; updatedAt: string | null }>;
  calendarConnections: Array<{ provider: string; status: string; lastSyncError: string | null; lastSyncedAt?: string | null }>;
};
type Health = { id: string; name: string; category: string; status: "healthy" | "degraded" | "authentication_required" | "disconnected" | "unknown"; detail: string };
type HealthResponse = { integrations: Health[]; checkedAt: string; note: string };
type AuditEvent = { id: string; eventType: string; createdAt: string; category: string };

const CATEGORIES = ["all", "calendar", "telephony", "payments", "communication", "automation", "developer"] as const;

const PROVIDERS: Array<{ id: string; key: string; category: (typeof CATEGORIES)[number]; href: string | null; action: "configure" | "manage" | "unavailable" | "learn" }> = [
  { id: "google", key: "Google Calendar", category: "calendar", href: "/business/integrations", action: "configure" },
  { id: "calcom", key: "Cal.com", category: "calendar", href: "/business/integrations", action: "configure" },
  { id: "calendly", key: "Calendly", category: "calendar", href: "/business/integrations", action: "configure" },
  { id: "twilio", key: "Twilio", category: "telephony", href: "/phone-numbers", action: "manage" },
  { id: "telnyx", key: "Telnyx", category: "telephony", href: "/phone-numbers", action: "manage" },
  { id: "billing", key: "Billing provider", category: "payments", href: "/workspace/billing", action: "manage" },
  { id: "email", key: "Email", category: "communication", href: "/account/notifications", action: "manage" },
  { id: "sms", key: "SMS", category: "communication", href: "/account/notifications", action: "manage" },
  { id: "whatsapp", key: "WhatsApp", category: "communication", href: null, action: "unavailable" },
  { id: "zapier", key: "Zapier", category: "automation", href: "/business/integrations", action: "learn" },
  { id: "mcp", key: "MCP", category: "automation", href: "/workspace/api-keys", action: "manage" },
  { id: "api_keys", key: "API access", category: "developer", href: "/workspace/api-keys", action: "manage" },
  { id: "webhooks", key: "Webhooks", category: "developer", href: "/workspace/webhooks", action: "manage" },
];

/** Hub over existing integration data. No provider API calls are made here. */
export function IntegrationsHubSurface() {
  const { i18n, t } = useTranslation("settings");
  const s = (key: string) => t(`integrationsHub.${key}`);
  const { business } = useActiveBusiness();
  const businessId = business?.businessId ?? "";
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("all");

  const integrations = useQuery({
    queryKey: ["integrations", businessId],
    queryFn: () => requestJson<IntegrationsResponse>(`/api/integrations?businessId=${encodeURIComponent(businessId)}`),
    enabled: Boolean(businessId),
  });
  const health = useQuery({
    queryKey: ["integrations-health", businessId],
    queryFn: () => requestJson<HealthResponse>(`/api/integrations/health?businessId=${encodeURIComponent(businessId)}`),
    enabled: Boolean(businessId),
  });
  const activity = useQuery({
    queryKey: ["integration-activity", businessId],
    queryFn: () => requestJson<{ events: AuditEvent[] }>(`/api/audit?businessId=${encodeURIComponent(businessId)}&category=integrations&limit=10`),
    enabled: Boolean(businessId),
  });

  const healthBy = (id: string) => health.data?.integrations.find((item) => item.id === id);
  const connected = health.data?.integrations.filter((item) => item.status === "healthy").length ?? 0;
  const attention = health.data?.integrations.filter((item) => item.status === "degraded" || item.status === "authentication_required").length ?? 0;
  const visible = PROVIDERS.filter((provider) => category === "all" || provider.category === category);

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex flex-col gap-1"><h1 className="type-page-title">{s("title")}</h1><p className="type-body-muted">{s("description")}</p></div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Card><CardContent className="flex flex-col gap-1"><span className="type-meta">{s("overview.connected")}</span><span className="type-metric-sm">{health.isLoading ? "—" : connected}</span></CardContent></Card>
        <Card><CardContent className="flex flex-col gap-1"><span className="type-meta">{s("overview.attention")}</span><span className="type-metric-sm">{health.isLoading ? "—" : attention}</span></CardContent></Card>
        <Card><CardContent className="flex flex-col gap-1"><span className="type-meta">{s("overview.checkedAt")}</span><span className="type-body">{health.data?.checkedAt ? formatDateTime(health.data.checkedAt, i18n.language, { dateStyle: "medium", timeStyle: "short" }) : "—"}</span></CardContent></Card>
      </div>

      <Select items={CATEGORIES.map((value) => ({ value, label: s(`categories.${value}`) }))} onValueChange={(value) => setCategory((value as (typeof CATEGORIES)[number]) ?? "all")} value={category}>
        <SelectTrigger aria-label={s("categories.all")} className="w-full sm:w-56"><SelectValue /></SelectTrigger>
        <SelectContent><SelectGroup>{CATEGORIES.map((value) => <SelectItem key={value} value={value}>{s(`categories.${value}`)}</SelectItem>)}</SelectGroup></SelectContent>
      </Select>

      {integrations.isLoading || health.isLoading ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2, 3].map((index) => <IntegrationCardSkeleton key={index} label={s("title")} />)}</div> : null}
      {!integrations.isLoading && !health.isLoading ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {visible.map((provider) => {
          const status = healthBy(provider.id)?.status ?? "unknown";
          const detail = healthBy(provider.id)?.detail ?? s("unavailable");
          const button = provider.action === "unavailable" ? <Button disabled variant="outline">{s("actions.unavailable")}</Button> : provider.href ? <Button nativeButton={false} render={<Link href={provider.href} />} size="sm" variant="outline">{s(`actions.${provider.action}`)}</Button> : null;
          return <Card key={provider.id}><CardContent className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-2"><h2 className="type-section-title">{provider.key}</h2><Badge variant="secondary">{s(`categories.${provider.category}`)}</Badge></div>
            <p className="type-body-muted">{detail}</p>
            <StatusLine status={status} label={s(`status.${status}`)} />
            {button}
          </CardContent></Card>;
        })}
      </div> : null}

      <Card><CardContent className="flex flex-col gap-2">
        <h2 className="type-section-title">{s("health.title")}</h2>
        <p className="type-body-muted">{s("health.note")}</p>
        {health.data?.integrations.map((item) => <div className="flex flex-wrap justify-between gap-2 rounded-md border px-3 py-2" key={item.id}><span className="type-body">{item.name}</span><span className="type-meta">{s(`status.${item.status}`)}</span></div>)}
      </CardContent></Card>

      <Card><CardContent className="flex flex-col gap-2">
        <h2 className="type-section-title">{s("activity.title")}</h2>
        {activity.isError ? <p className="type-body text-destructive" role="alert">{s("activity.denied")}</p> : null}
        {activity.data?.events.map((event) => <div className="flex flex-wrap justify-between gap-2" key={event.id}><span className="type-body">{event.eventType}</span><span className="type-meta">{formatDateTime(event.createdAt, i18n.language, { dateStyle: "medium", timeStyle: "short" })}</span></div>)}
        {!activity.data?.events.length ? <EmptyState title={s("activity.empty")} /> : null}
      </CardContent></Card>
    </div>
  );
}

function StatusLine({ status, label }: { status: string; label: string }) {
  return <div className="flex items-center gap-2"><span aria-hidden="true" className={`size-2 rounded-full ${status === "healthy" ? "bg-emerald-500" : status === "degraded" || status === "authentication_required" ? "bg-amber-500" : status === "disconnected" ? "bg-muted-foreground/40" : "bg-slate-400"}`} /><span className="type-meta">{label}</span></div>;
}
