"use client";

import { useState } from "react";
import { useTranslation } from "react-i18next";

import { CRM_SEGMENTS, type CrmSegment } from "@Callivio/shared";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { CrmActivitySurface } from "./crm-activity-surface";
import { CrmOverview } from "./crm-overview";
import { LiveContactsSurface } from "./live-contacts-surface";

/** One CRM surface backed by the existing contacts, calls and appointments. */
export function CrmSurface() {
  const { t } = useTranslation("contacts");
  const [tab, setTab] = useState("customers");
  const [segment, setSegment] = useState<CrmSegment | undefined>();

  return (
    <div className="flex flex-1 flex-col gap-6">
      <CrmOverview />
      <Tabs
        onValueChange={(value) => {
          if (value === "customers") setSegment(undefined);
          setTab(value);
        }}
        value={tab}
      >
        <TabsList>
          <TabsTrigger value="customers">{t("crm.tabs.contacts")}</TabsTrigger>
          <TabsTrigger value="leads">{t("crm.tabs.leads")}</TabsTrigger>
          <TabsTrigger value="activity">{t("crm.tabs.activity")}</TabsTrigger>
          <TabsTrigger value="segments">{t("crm.tabs.segments")}</TabsTrigger>
        </TabsList>
        <TabsContent className="flex flex-col gap-4" value="customers">
          <LiveContactsSurface segment={segment} title={segment ? t(`crm.segments.${segment}`) : undefined} />
        </TabsContent>
        <TabsContent className="flex flex-col gap-4" value="leads">
          <LiveContactsSurface leadStatus="new" title={t("crm.leads.title")} />
        </TabsContent>
        <TabsContent value="activity">
          <CrmActivitySurface />
        </TabsContent>
        <TabsContent value="segments">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {CRM_SEGMENTS.map((item) => (
              <button
                className="text-left"
                key={item}
                onClick={() => { setSegment(item); setTab("customers"); }}
                type="button"
              >
                <Card className="transition-colors hover:bg-accent">
                  <CardContent className="type-item-title">{t(`crm.segments.${item}`)}</CardContent>
                </Card>
              </button>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
