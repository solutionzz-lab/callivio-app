"use client";

import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const VARIABLES = [
  "business_name",
  "customer_name",
  "service_name",
  "appointment_date",
  "appointment_time",
  "business_phone",
  "booking_reference",
] as const;

const TEMPLATES = [
  { key: "confirmed", text: "{{business_name}}: {{customer_name}}, your {{service_name}} appointment is confirmed for {{appointment_date}} at {{appointment_time}}. Ref {{booking_reference}}. Questions? Call {{business_phone}}." },
  { key: "reminder", text: "Reminder: {{customer_name}}, your {{service_name}} appointment with {{business_name}} is {{appointment_date}} at {{appointment_time}}. Ref {{booking_reference}}." },
  { key: "rescheduled", text: "{{business_name}}: your {{service_name}} appointment was rescheduled to {{appointment_date}} at {{appointment_time}}. Ref {{booking_reference}}." },
  { key: "cancelled", text: "{{business_name}}: your {{service_name}} appointment on {{appointment_date}} at {{appointment_time}} was cancelled. Ref {{booking_reference}}." },
  { key: "videoLink", text: "{{business_name}}: your appointment video link is ready. Ref {{booking_reference}}." },
] as const;

/** Read-only preview of system-managed templates; never sends a message. */
export function MessageTemplatesSurface() {
  const { t } = useTranslation("settings");
  const [selected, setSelected] = useState<string>("confirmed");
  const template = TEMPLATES.find((item) => item.key === selected) ?? TEMPLATES[0];
  const preview = useMemo(() => template.text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => `[${name}]`), [template]);
  const options = TEMPLATES.map((item) => ({ value: item.key, label: t(`communication.templates.${item.key}`) }));

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex flex-col gap-1"><h1 className="type-page-title">{t("communication.templates.title")}</h1><p className="type-body-muted">{t("communication.templates.description")}</p></div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardContent className="flex flex-col gap-3">
          <h2 className="type-section-title">{t("communication.templates.variables")}</h2>
          {VARIABLES.map((variable) => <div className="flex flex-wrap justify-between gap-2" key={variable}><code className="type-body">{'{{'}{variable}{'}}'}</code><span className="type-body-muted">{t(`communication.templates.${variable}`)}</span></div>)}
          <p className="type-body-muted">{t("communication.templates.stopFooter")}</p>
        </CardContent></Card>
        <Card><CardContent className="flex flex-col gap-3">
          <h2 className="type-section-title">{t("communication.templates.preview")}</h2>
          <Select items={options} onValueChange={(value) => { if (typeof value === "string") setSelected(value); }} value={selected}>
            <SelectTrigger aria-label={t("communication.templates.preview")} className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent><SelectGroup>{options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectGroup></SelectContent>
          </Select>
          <div className="rounded-md border bg-muted/40 p-3 type-body whitespace-pre-wrap">{preview}</div>
          <p className="type-body-muted">{t("communication.templates.sample")}</p>
          <Badge className="self-start" variant="secondary">{t("communication.templates.systemManaged")}</Badge>
        </CardContent></Card>
      </div>
    </div>
  );
}
