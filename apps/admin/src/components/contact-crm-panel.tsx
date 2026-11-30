"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { LEAD_STAGES, type LeadStage } from "@Callivio/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { HiddenTextSkeleton } from "@/components/loading-skeletons";
import { formatDateTime } from "@/lib/locale";
import { requestJson } from "@/lib/request-json";
import { toast } from "sonner";

type Note = { id: string; body: string; authorUserId: string | null; createdAt: string; updatedAt: string };
type TimelineEvent = { id: string; type: string; title: string; detail: string | null; at: string };
type Count = { outcome?: string; status?: string; value: number };

function sum(rows: Count[] | undefined, keys: string[]): number {
  return (rows ?? []).filter((row) => keys.includes(row.outcome ?? row.status ?? "")).reduce((total, row) => total + row.value, 0);
}

function label(t: (key: string) => string, stage: string | null): string {
  return stage ? t(`crm.stages.${stage}`) : t("crm.stages.unset");
}

/** CRM-only view on an existing contact: stage, real counts, notes and timeline. */
export function ContactCrmPanel({
  businessId,
  callOutcomes,
  appointmentStatuses,
  canMutate,
  contactId,
  followUpAt,
  leadStatus,
  locale,
}: {
  businessId: string;
  callOutcomes?: Count[] | undefined;
  appointmentStatuses?: Count[] | undefined;
  canMutate: boolean;
  contactId: string;
  followUpAt: string | null;
  leadStatus: string | null;
  locale: string;
}) {
  const { t } = useTranslation("contacts");
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<Note | null>(null);
  const notes = useQuery({
    queryKey: ["contact-notes", businessId, contactId],
    queryFn: () => requestJson<{ notes: Note[] }>(`/api/contacts/${encodeURIComponent(contactId)}/notes?businessId=${encodeURIComponent(businessId)}`),
  });
  const timeline = useQuery({
    queryKey: ["contact-timeline", businessId, contactId],
    queryFn: () => requestJson<{ events: TimelineEvent[] }>(`/api/crm/activity?businessId=${encodeURIComponent(businessId)}&contactId=${encodeURIComponent(contactId)}`),
  });
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["contact-notes", businessId, contactId] });
    void queryClient.invalidateQueries({ queryKey: ["contact-timeline", businessId, contactId] });
    void queryClient.invalidateQueries({ queryKey: ["contacts", businessId] });
  };
  const saveLead = useMutation({
    mutationFn: (input: { leadStatus?: LeadStage | null; followUpAt?: string | null }) => requestJson(`/api/contacts/${encodeURIComponent(contactId)}/lead?businessId=${encodeURIComponent(businessId)}`, { method: "PATCH", body: JSON.stringify(input) }),
    onSuccess: () => { toast.success(t("crm.leads.saved")); invalidate(); },
    onError: () => toast.error(t("crm.leads.saveFailed")),
  });
  const saveNote = useMutation({
    mutationFn: (input: { body: string; noteId?: string }) => requestJson(input.noteId ? `/api/contacts/${encodeURIComponent(contactId)}/notes/${encodeURIComponent(input.noteId)}?businessId=${encodeURIComponent(businessId)}` : `/api/contacts/${encodeURIComponent(contactId)}/notes?businessId=${encodeURIComponent(businessId)}`, { method: input.noteId ? "PATCH" : "POST", body: JSON.stringify({ body: input.body }) }),
    onSuccess: () => { setDraft(""); setEditing(null); toast.success(t("crm.notes.saved")); invalidate(); },
    onError: () => toast.error(t("crm.notes.failed")),
  });
  const stats = [
    { key: "answered", value: sum(callOutcomes, ["completed", "transferred"]) },
    { key: "missed", value: sum(callOutcomes, ["missed"]) },
    { key: "aiHandled", value: sum(callOutcomes, ["completed"]) },
    { key: "transferred", value: sum(callOutcomes, ["transferred"]) },
    { key: "upcoming", value: sum(appointmentStatuses, ["confirmed", "pending", "syncing"]) },
    { key: "cancelled", value: sum(appointmentStatuses, ["canceled", "cancelled"]) },
    { key: "completed", value: sum(appointmentStatuses, ["completed"]) },
  ];

  return (
    <div className="flex flex-col gap-6 py-4">
      <Card>
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <span className="type-meta">{t("crm.leads.stage")}</span>
              <Select disabled={!canMutate || saveLead.isPending} items={[{ value: "", label: t("crm.stages.unset") }, ...LEAD_STAGES.map((stage) => ({ value: stage, label: label(t, stage) }))]} onValueChange={(value) => saveLead.mutate({ leadStatus: (value as LeadStage) || null })} value={leadStatus ?? ""}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent><SelectGroup>{[{ value: "", label: t("crm.stages.unset") }, ...LEAD_STAGES.map((stage) => ({ value: stage, label: label(t, stage) }))].map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectGroup></SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1">
              <span className="type-meta">{t("crm.leads.followUp")}</span>
              <Input disabled={!canMutate || saveLead.isPending} onChange={(event) => saveLead.mutate({ followUpAt: event.target.value || null })} type="date" value={followUpAt ? followUpAt.slice(0, 10) : ""} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {stats.map((stat) => <div className="flex flex-col" key={stat.key}><span className="type-metric-sm">{stat.value}</span><span className="type-meta">{t(`crm.stats.${stat.key}`)}</span></div>)}
          </div>
        </CardContent>
      </Card>

      <section aria-busy={notes.isLoading || undefined} className="flex flex-col gap-3">
        <h3 className="type-section-title">{t("crm.notes.title")}</h3>
        {canMutate ? <div className="flex flex-col gap-2">
          <Textarea aria-label={t("crm.notes.add")} disabled={saveNote.isPending} onChange={(event) => setDraft(event.target.value)} placeholder={t("crm.notes.placeholder")} value={draft} />
          <Button className="self-end" disabled={!draft.trim() || saveNote.isPending} onClick={() => saveNote.mutate({ body: draft })}>{t("crm.notes.save")}</Button>
        </div> : null}
        {notes.isLoading ? <HiddenTextSkeleton skeletonClassName="h-10 w-full">{t("crm.notes.title")}</HiddenTextSkeleton> : null}
        {notes.data?.notes.length === 0 ? <p className="type-body-muted">{t("crm.notes.empty")}</p> : null}
        {notes.data?.notes.map((note) => (
          <Card key={note.id}>
            <CardContent className="flex flex-col gap-2">
              {editing?.id === note.id && canMutate
                ? <><Textarea value={editing.body} onChange={(event) => setEditing({ ...editing, body: event.target.value })} /><div className="flex gap-2"><Button disabled={saveNote.isPending} onClick={() => saveNote.mutate({ body: editing.body, noteId: note.id })} size="sm">{t("crm.notes.save")}</Button><Button onClick={() => setEditing(null)} size="sm" variant="ghost">{t("crm.notes.cancel")}</Button></div></>
                : <><p className="type-body whitespace-pre-wrap">{note.body}</p><div className="flex flex-wrap items-center gap-2"><span className="type-meta">{formatDateTime(note.createdAt, locale, { dateStyle: "medium", timeStyle: "short" })}</span>{note.updatedAt !== note.createdAt ? <span className="type-meta">{t("crm.notes.edit")}</span> : null}{canMutate ? <Button className="ml-auto" onClick={() => setEditing(note)} size="sm" variant="ghost">{t("crm.notes.edit")}</Button> : null}</div></>}
            </CardContent>
          </Card>
        ))}
      </section>

      <section aria-busy={timeline.isLoading || undefined} className="flex flex-col gap-3">
        <h3 className="type-section-title">{t("crm.timeline.title")}</h3>
        {timeline.isLoading ? <HiddenTextSkeleton skeletonClassName="h-10 w-full">{t("crm.timeline.title")}</HiddenTextSkeleton> : null}
        {timeline.data?.events.length === 0 ? <p className="type-body-muted">{t("crm.timeline.empty")}</p> : null}
        <div className="flex flex-col gap-2">
          {timeline.data?.events.map((event) => (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-card px-3 py-2" key={event.id}>
              <div className="flex min-w-0 flex-wrap items-center gap-2"><Badge variant="secondary">{t(`crm.timeline.${event.type}`)}</Badge><span className="type-body truncate">{event.title}</span>{event.detail ? <span className="type-body-muted truncate">{event.detail}</span> : null}</div>
              <span className="type-meta">{formatDateTime(event.at, locale, { dateStyle: "medium", timeStyle: "short" })}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
