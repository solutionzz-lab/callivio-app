"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { useActiveBusiness } from "@/hooks/use-active-business";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/locale";
import { requestJson } from "@/lib/request-json";

type Opportunity = {
  id: string;
  callId: string;
  contactId: string | null;
  contactName: string | null;
  callerPhone: string | null;
  category: string;
  source: string;
  status: string;
  priority: string;
  priorityReason: string | null;
  assigneeName: string | null;
  attempts: number;
  detectedAt: string;
  nextActionAt: string | null;
};

type Summary = {
  missedCalls: number;
  awaitingCallback: number;
  scheduled: number;
  completedCallbacks: number;
  recovered: number;
  unreachable: number;
  appointmentsRecovered: number;
  byCategory: Record<string, number>;
};

function Stat({ label, value, loading }: { label: string; value: number; loading?: boolean }) {
  return (
    <div className="rounded-lg border bg-background p-4">
      <p className="type-caption text-muted-foreground">{label}</p>
      {loading ? <Skeleton className="mt-2 h-8 w-12" /> : <p className="type-item-title">{value}</p>}
    </div>
  );
}

export function CallRecoverySurface() {
  const { t } = useTranslation("call-recovery");
  const { i18n } = useTranslation();
  const { business } = useActiveBusiness();
  const businessId = business?.businessId;
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");

  const summary = useQuery({
    queryKey: ["call-recovery", "analytics", businessId],
    queryFn: () => requestJson<Summary>("/api/call-recovery/analytics"),
    enabled: Boolean(business),
  });

  const list = useQuery({
    queryKey: ["call-recovery", "list", businessId, statusFilter],
    queryFn: () => requestJson<{ items: Opportunity[]; nextCursor: string | null }>(
      statusFilter ? `/api/call-recovery?status=${statusFilter}` : "/api/call-recovery",
    ),
    enabled: Boolean(business),
  });

  const act = useMutation({
    mutationFn: (input: Record<string, unknown>) => requestJson(`/api/call-recovery/${selected}`, { method: "PATCH", body: JSON.stringify(input) }),
    onSuccess: async () => {
      setNote("");
      await queryClient.invalidateQueries({ queryKey: ["call-recovery", businessId] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const items = list.data?.items ?? [];
  const s = summary.data;

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <h1 className="type-item-title">{t("title")}</h1>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <Stat label={t("missedCalls")} value={s?.missedCalls ?? 0} loading={summary.isPending} />
        <Stat label={t("awaitingCallback")} value={s?.awaitingCallback ?? 0} loading={summary.isPending} />
        <Stat label={t("scheduled")} value={s?.scheduled ?? 0} loading={summary.isPending} />
        <Stat label={t("completedCallbacks")} value={s?.completedCallbacks ?? 0} loading={summary.isPending} />
        <Stat label={t("recovered")} value={s?.recovered ?? 0} loading={summary.isPending} />
        <Stat label={t("unreachable")} value={s?.unreachable ?? 0} loading={summary.isPending} />
        <Stat label={t("appointmentsRecovered")} value={s?.appointmentsRecovered ?? 0} loading={summary.isPending} />
      </div>

      <Tabs defaultValue="opportunities">
        <TabsList>
          <TabsTrigger value="opportunities">{t("tabs.opportunities")}</TabsTrigger>
          <TabsTrigger value="detail">{t("tabs.detail")}</TabsTrigger>
        </TabsList>

        <TabsContent value="opportunities">
          <div className="mb-3 flex flex-wrap gap-2">
            <Button onClick={() => setStatusFilter("")} size="sm" variant={!statusFilter ? "secondary" : "ghost"}>{t("all")}</Button>
            {["new", "callback_requested", "scheduled", "recovered", "unreachable"].map((status) => (
              <Button key={status} onClick={() => setStatusFilter(status)} size="sm" variant={statusFilter === status ? "secondary" : "ghost"}>
                {t(`status.${status}`)}
              </Button>
            ))}
          </div>
          {list.isPending ? (
            <div className="flex flex-col gap-2">{[1, 2, 3, 4].map((i) => <Skeleton className="h-14 w-full" key={i} />)}</div>
          ) : items.length === 0 ? (
            <EmptyState title={t("empty")} />
          ) : (
            <ul className="flex flex-col gap-2">
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    className="w-full rounded-lg border p-3 text-left hover:bg-muted"
                    onClick={() => setSelected(item.id)}
                  >
                    <span className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="type-item-title">{item.contactName ?? item.callerPhone ?? t("unknownCaller")}</span>
                      <span className="type-caption text-muted-foreground">{formatDateTime(item.detectedAt, i18n.language)}</span>
                    </span>
                    <span className="mt-1 flex flex-wrap gap-2 type-caption text-muted-foreground">
                      <span>{t(`category.${item.category}`)}</span>
                      <span>· {t(`status.${item.status}`)}</span>
                      {item.priority === "high" ? <span className="text-primary">· {t("highPriority")}</span> : null}
                      {item.assigneeName ? <span>· {item.assigneeName}</span> : null}
                      <span>· {t("attempts")}: {item.attempts}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="detail">
          {selected ? (
            <div className="flex max-w-2xl flex-col gap-3">
              <p className="type-body-muted">{t("selectedCall")}: {selected.slice(0, 8)}</p>
              <div className="flex flex-wrap gap-2">
                <Button disabled={act.isPending} onClick={() => act.mutate({ status: "callback_requested" })} size="sm">{t("requestCallback")}</Button>
                <Button disabled={act.isPending} onClick={() => act.mutate({ status: "scheduled" })} size="sm" variant="outline">{t("schedule")}</Button>
                <Button disabled={act.isPending} onClick={() => act.mutate({ status: "recovered" })} size="sm" variant="outline">{t("markRecovered")}</Button>
                <Button disabled={act.isPending} onClick={() => act.mutate({ status: "unreachable" })} size="sm" variant="ghost">{t("markUnreachable")}</Button>
                <Button disabled={act.isPending} onClick={() => act.mutate({ status: "do_not_contact" })} size="sm" variant="ghost">{t("doNotContact")}</Button>
              </div>
              <Textarea onChange={(event) => setNote(event.target.value)} placeholder={t("notePlaceholder")} value={note} />
              <div className="flex gap-2">
                <Button disabled={!note.trim() || act.isPending} onClick={() => act.mutate({ note })}>{t("saveNote")}</Button>
                <Button disabled={act.isPending} onClick={() => act.mutate({ priority: "high" })} variant="outline">{t("highPriority")}</Button>
              </div>
            </div>
          ) : (
            <EmptyState title={t("selectOpportunity")} />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}