"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { useActiveBusiness } from "@/hooks/use-active-business";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { requestJson } from "@/lib/request-json";

type Rules = {
  enabled: boolean;
  qualifyDispositions: string[];
  followUpChannel: "none" | "sms" | "email";
  waitMinutes: number;
  maxAttempts: number;
  retryWindowStartHour: number;
  retryWindowEndHour: number;
  notifyStaff: boolean;
};

type Template = { id: string; kind: string; channel: string; body: string; version: number };

export function CallRecoveryRulesSurface() {
  const { t } = useTranslation("call-recovery");
  const { business } = useActiveBusiness();
  const businessId = business?.businessId;
  const queryClient = useQueryClient();
  const [rules, setRules] = useState<Rules | null>(null);
  const [kind, setKind] = useState("missed_call");
  const [channel, setChannel] = useState<"sms" | "email">("sms");
  const [body, setBody] = useState("");

  const current = useQuery({
    queryKey: ["call-recovery", "rules", businessId],
    queryFn: () => requestJson<{ rules: Rules }>("/api/call-recovery/rules"),
    enabled: Boolean(business),
  });
  const templates = useQuery({
    queryKey: ["call-recovery", "templates", businessId],
    queryFn: () => requestJson<{ templates: Template[] }>("/api/call-recovery/templates"),
    enabled: Boolean(business),
  });

  useEffect(() => { if (current.data?.rules) setRules(current.data.rules); }, [current.data]);

  const save = useMutation({
    mutationFn: () => requestJson("/api/call-recovery/rules", { method: "PATCH", body: JSON.stringify(rules) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["call-recovery", "rules", businessId] }); toast.success(t("rulesSaved")); },
    onError: (error: Error) => toast.error(error.message),
  });
  const saveTemplate = useMutation({
    mutationFn: () => requestJson("/api/call-recovery/templates", { method: "POST", body: JSON.stringify({ kind, channel, body }) }),
    onSuccess: async () => { setBody(""); await queryClient.invalidateQueries({ queryKey: ["call-recovery", "templates", businessId] }); },
    onError: (error: Error) => toast.error(error.message),
  });

  if (!rules) return <div className="p-6"><Skeleton className="h-40 w-full" /></div>;

  return (
    <div className="flex max-w-2xl flex-col gap-6 p-4 md:p-6">
      <h1 className="type-item-title">{t("rulesTitle")}</h1>

      <div className="flex flex-col gap-3 rounded-lg border p-4">
        <label className="flex items-center gap-2 type-body">
          <input checked={rules.enabled} onChange={(event) => setRules({ ...rules, enabled: event.target.checked })} type="checkbox" />
          {t("enableAutomation")}
        </label>
        <p className="type-caption text-muted-foreground">{t("automationOffHint")}</p>

        <label className="type-body">{t("followUpChannel")}</label>
        <Input onChange={(event) => setRules({ ...rules, followUpChannel: event.target.value as Rules["followUpChannel"] })} value={rules.followUpChannel} />

        <label className="type-body">{t("waitMinutes")}</label>
        <Input onChange={(event) => setRules({ ...rules, waitMinutes: Number(event.target.value) })} type="number" value={rules.waitMinutes} />

        <label className="type-body">{t("maxAttempts")}</label>
        <Input onChange={(event) => setRules({ ...rules, maxAttempts: Number(event.target.value) })} type="number" value={rules.maxAttempts} />

        <label className="type-body">{t("retryWindow")}</label>
        <div className="flex gap-2">
          <Input onChange={(event) => setRules({ ...rules, retryWindowStartHour: Number(event.target.value) })} type="number" value={rules.retryWindowStartHour} />
          <Input onChange={(event) => setRules({ ...rules, retryWindowEndHour: Number(event.target.value) })} type="number" value={rules.retryWindowEndHour} />
        </div>

        <Button disabled={save.isPending} onClick={() => save.mutate()}>{t("saveRules")}</Button>
      </div>

      <div className="flex flex-col gap-3 rounded-lg border p-4">
        <h2 className="type-item-title">{t("templatesTitle")}</h2>
        <Input onChange={(event) => setKind(event.target.value)} placeholder={t("templateKind")} value={kind} />
        <Input onChange={(event) => setChannel(event.target.value as "sms" | "email")} placeholder={t("templateChannel")} value={channel} />
        <Textarea onChange={(event) => setBody(event.target.value)} placeholder={t("templateBody")} value={body} />
        <Button disabled={!body.trim() || saveTemplate.isPending} onClick={() => saveTemplate.mutate()}>{t("saveTemplate")}</Button>
        <ul className="flex flex-col gap-2">
          {(templates.data?.templates ?? []).map((template) => (
            <li className="rounded-md border p-2 type-caption text-muted-foreground" key={template.id}>
              {template.kind} · {template.channel} · v{template.version}: {template.body.slice(0, 80)}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}