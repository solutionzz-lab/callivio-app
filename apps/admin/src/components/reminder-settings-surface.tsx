"use client";

import Link from "next/link";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

/** Read-only view of the reminder behavior implemented in the notification domain. */
export function ReminderSettingsSurface() {
  const { t } = useTranslation("settings");
  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex flex-col gap-1"><h1 className="type-page-title">{t("communication.reminders.title")}</h1><p className="type-body-muted">{t("communication.reminders.description")}</p></div>
      <Card><CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2"><h2 className="type-section-title">{t("communication.reminders.current")}</h2><Badge variant="secondary">24h</Badge></div>
        <p className="type-body">{t("communication.reminders.timing")}</p>
        <p className="type-body">{t("communication.reminders.revalidate")}</p>
        <p className="type-body-muted">{t("communication.reminders.noCustom")}</p>
        <Button className="self-start" nativeButton={false} render={<Link href="/account/notifications" />} variant="outline">{t("communication.reminders.link")}</Button>
      </CardContent></Card>
    </div>
  );
}
