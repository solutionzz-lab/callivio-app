"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { widgetEmbedSnippet } from "@Callivio/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CredentialRowsSkeleton } from "@/components/loading-skeletons";
import { LiveWidgetSettingsSurface } from "@/components/live-widget-settings-surface";
import { useActiveBusiness } from "@/hooks/use-active-business";
import { formatDateTime } from "@/lib/locale";
import { requestJson } from "@/lib/request-json";

type WidgetKey = {
  id: string;
  key: string | null;
  label: string | null;
  status: string;
  agentId: string;
  allowedOrigins: string[];
  lastUsedAt: string | null;
  createdAt: string;
};
type KeysResponse = { keys: WidgetKey[]; issuanceEnabled: boolean };

const TABS = ["overview", "installation", "appearance", "conversations", "analytics"] as const;

/** Dedicated widget hub over the existing widget-key APIs and agent settings. */
export function ChatWidgetSurface({ appOrigin }: { appOrigin: string }) {
  const { i18n, t } = useTranslation("settings");
  const s = (key: string) => t(`chatWidgetHub.${key}`);
  const { business } = useActiveBusiness();
  const businessId = business?.businessId ?? "";
  const [tab, setTab] = useState<(typeof TABS)[number]>("overview");
  const keys = useQuery({
    queryKey: ["widget-keys", businessId],
    queryFn: () => requestJson<KeysResponse>(`/api/widget-keys?businessId=${encodeURIComponent(businessId)}`),
    enabled: Boolean(businessId),
  });
  const activeKeys = (keys.data?.keys ?? []).filter((key) => key.status === "active" && key.key);
  const snippet = activeKeys[0]?.key ? widgetEmbedSnippet(appOrigin, activeKeys[0].key) : null;
  const lastActivity = (keys.data?.keys ?? []).map((key) => key.lastUsedAt).filter(Boolean).sort().at(-1) ?? null;

  const copySnippet = () => {
    if (!snippet) return;
    void navigator.clipboard.writeText(snippet).then(() => toast.success(s("install.copied")));
  };

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex flex-col gap-1"><h1 className="type-page-title">{s("title")}</h1><p className="type-body-muted">{s("description")}</p></div>
      <Tabs onValueChange={(value) => setTab(value as (typeof TABS)[number])} value={tab}>
        <TabsList>{TABS.map((name) => <TabsTrigger key={name} value={name}>{s(`tabs.${name}`)}</TabsTrigger>)}</TabsList>

        <TabsContent value="overview">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card><CardContent className="flex flex-col gap-1"><span className="type-meta">{s("overview.keys")}</span><span className="type-metric-sm">{keys.isLoading ? "—" : activeKeys.length}</span></CardContent></Card>
            <Card><CardContent className="flex flex-col gap-1"><span className="type-meta">{s("overview.lastActivity")}</span><span className="type-body">{lastActivity ? formatDateTime(lastActivity, i18n.language, { dateStyle: "medium", timeStyle: "short" }) : s("overview.notInstalled")}</span></CardContent></Card>
            <Card><CardContent className="flex flex-col gap-1"><span className="type-meta">{s("overview.issuance")}</span><span className="type-body">{keys.isLoading ? "—" : keys.data?.issuanceEnabled ? s("overview.enabled") : s("overview.disabled")}</span></CardContent></Card>
            <Card><CardContent className="flex flex-col gap-1"><span className="type-meta">{s("overview.origins")}</span><span className="type-body">{keys.isLoading ? "—" : new Set(activeKeys.flatMap((key) => key.allowedOrigins)).size}</span></CardContent></Card>
          </div>
          <Card><CardContent className="flex flex-col gap-2">
            <p className="type-body">{s("overview.security")}</p>
            {activeKeys.map((key) => <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2" key={key.id}>
              <div className="flex flex-col"><span className="type-body">{key.label ?? key.id.slice(0, 8)}</span><span className="type-meta">{key.allowedOrigins.join(", ") || "—"}</span></div>
              <Badge variant="secondary">{key.status}</Badge>
            </div>)}
            {!activeKeys.length && !keys.isLoading ? <EmptyState title={s("install.noKeys")} /> : null}
            {keys.isLoading ? <CredentialRowsSkeleton actions={1} rows={3} /> : null}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="installation">
          <Card><CardContent className="flex flex-col gap-4">
            <h2 className="type-section-title">{s("install.title")}</h2>
            {snippet ? <>
              <span className="type-body">{s("install.step1Description")}</span>
              <pre className="overflow-x-auto rounded-md border bg-muted/40 p-3 type-body whitespace-pre-wrap">{snippet}</pre>
              <Button className="self-start" onClick={copySnippet}>{s("install.copy")}</Button>
              <div className="flex flex-col gap-1"><span className="type-item-title">{s("install.step2")}</span><pre className="overflow-x-auto rounded-md border bg-muted/40 p-3 type-body whitespace-pre-wrap">{`<!-- ${s("install.step1")} -->\n${snippet}`}</pre></div>
              <div className="flex flex-col gap-1"><span className="type-item-title">{s("install.step3")}</span><pre className="overflow-x-auto rounded-md border bg-muted/40 p-3 type-body whitespace-pre-wrap">{`useEffect(() => {\n  const script = document.createElement("script");\n  script.src = "${appOrigin}/embed.js?key=${activeKeys[0]!.key}";\n  script.async = true;\n  document.body.appendChild(script);\n  return () => script.remove();\n}, []);`}</pre><span className="type-body-muted">{s("install.step3Description")}</span></div>
              <div className="flex flex-col gap-1"><span className="type-item-title">{s("install.step4")}</span><pre className="overflow-x-auto rounded-md border bg-muted/40 p-3 type-body whitespace-pre-wrap">{`import Script from "next/script";\n\n<Script src="${appOrigin}/embed.js?key=${activeKeys[0]!.key}" strategy="afterInteractive" />`}</pre><span className="type-body-muted">{s("install.step4Description")}</span></div>
            </> : <EmptyState title={s("install.noKeys")} />}
            <div className="flex flex-col gap-1"><span className="type-item-title">{s("install.test")}</span><span className="type-body-muted">{s("install.testDescription")}</span></div>
            <p className="type-body-muted">{s("note.publishOrigin")}</p>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="appearance"><LiveWidgetSettingsSurface /></TabsContent>

        <TabsContent value="conversations">
          <Card><CardContent className="flex flex-col gap-3"><p className="type-body">{s("install.testDescription")}</p><Button className="self-start" nativeButton={false} render={<Link href="/inbox?channel=web_chat" />}>{s("links.conversations")}</Button></CardContent></Card>
        </TabsContent>

        <TabsContent value="analytics">
          <Card><CardContent className="flex flex-col gap-3"><p className="type-body-muted">{s("description")}</p><Button className="self-start" nativeButton={false} render={<Link href="/analytics" />}>{s("links.analytics")}</Button></CardContent></Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
