"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { ContactRowsSkeleton } from "@/components/loading-skeletons";
import { useActiveBusiness } from "@/hooks/use-active-business";
import { formatDateTime } from "@/lib/locale";
import { formatPhoneNumberDisplay, normalizePhoneNumber } from "@/lib/phone";
import { requestJson } from "@/lib/request-json";
import { PhoneNumberChooser, phoneNumberChooserApi, type AvailableNumberSummary } from "@/components/phone-number-chooser";
import { phoneNumberChooserText } from "@/components/live-phone-number-settings-surface";

type PhoneNumber = {
  id: string;
  e164: string;
  carrier: string;
  status: string;
  agentId: string;
  voiceEnabled: boolean;
  smsEnabled: boolean;
  providerPhoneId: string | null;
  forwardingDetectedAt: string | null;
  forwardingConfirmedAt: string | null;
  forwardedFromE164: string | null;
  reclaimScheduledAt: string | null;
  webhookStatus: string | null;
  lastWebhookSyncAt: string | null;
  lastWebhookError: string | null;
  createdAt: string;
  monthlyPriceCents: number | null;
};
type NumbersResponse = { phoneNumbers: PhoneNumber[] };
type Forwarding = { status: string; detected: boolean; confirmed: boolean; forwardedFrom: string | null; note: string | null };
type ActivityEvent = { id: string; type: string; at: string; title: string; detail: string | null };
type Agent = { id: string; name: string };

const TABS = ["myNumbers", "connect", "getNew", "routing", "activity", "configuration"] as const;

/** Business-level phone number management over the existing telephony APIs. */
export function PhoneNumberManagementSurface() {
  const { i18n, t } = useTranslation("settings");
  const queryClient = useQueryClient();
  const { business } = useActiveBusiness();
  const businessId = business?.businessId ?? "";
  const [tab, setTab] = useState<(typeof TABS)[number]>("myNumbers");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [pageIndex, setPageIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [connectNumber, setConnectNumber] = useState("");
  const [chooserOpen, setChooserOpen] = useState(false);
  const [confirming, setConfirming] = useState<AvailableNumberSummary | null>(null);
  const [releaseId, setReleaseId] = useState<string | null>(null);
  const pageSize = 10;

  const numbers = useQuery({
    queryKey: ["phone-numbers", businessId],
    queryFn: () => requestJson<NumbersResponse>(`/api/phone-numbers?businessId=${encodeURIComponent(businessId)}`),
    enabled: Boolean(businessId),
  });
  const agents = useQuery({
    queryKey: ["agents", businessId],
    queryFn: () => requestJson<Agent[]>(`/api/agents?businessId=${encodeURIComponent(businessId)}`),
    enabled: Boolean(businessId),
  });
  const selected = numbers.data?.phoneNumbers.find((number) => number.id === selectedId) ?? numbers.data?.phoneNumbers[0] ?? null;
  const forwarding = useQuery({
    queryKey: ["number-forwarding", businessId, selected?.id],
    queryFn: () => requestJson<Forwarding>(`/api/phone-numbers/${encodeURIComponent(selected!.id)}/forwarding?businessId=${encodeURIComponent(businessId)}`),
    enabled: Boolean(businessId && selected?.id),
  });
  const activity = useQuery({
    queryKey: ["number-activity", businessId, selected?.id],
    queryFn: () => requestJson<{ events: ActivityEvent[] }>(`/api/phone-numbers/${encodeURIComponent(selected!.id)}/activity?businessId=${encodeURIComponent(businessId)}`),
    enabled: Boolean(businessId && selected?.id && tab === "activity"),
  });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["phone-numbers", businessId] });

  const assign = useMutation({
    mutationFn: (input: { id: string; agentId: string }) => requestJson("/api/agents/channels", { method: "PUT", body: JSON.stringify({ kind: "phone_number", id: input.id, agentId: input.agentId }) }),
    onSuccess: () => { refresh(); void queryClient.invalidateQueries({ queryKey: ["agents", businessId] }); },
    onError: () => toast.error(t("phoneManagement.detail.loadFailed")),
  });
  const release = useMutation({
    mutationFn: (id: string) => requestJson("/api/phone-numbers", { method: "DELETE", body: JSON.stringify({ phoneNumberId: id }) }),
    onSuccess: () => { setReleaseId(null); setSelectedId(null); refresh(); },
    onError: () => toast.error(t("phoneManagement.detail.releaseFailed")),
  });
  const confirmForwarding = useMutation({
    mutationFn: () => requestJson("/api/setup/forwarding", { method: "POST", body: JSON.stringify({}) }),
    onSuccess: () => { refresh(); void queryClient.invalidateQueries({ queryKey: ["number-forwarding", businessId] }); },
  });

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (numbers.data?.phoneNumbers ?? []).filter((number) => (!needle || number.e164.toLowerCase().includes(needle)) && (!statusFilter || number.status === statusFilter));
  }, [numbers.data, search, statusFilter]);
  const pageRows = filtered.slice(pageIndex * pageSize, pageIndex * pageSize + pageSize);
  const statusLabel = (status: string) => t(`phoneManagement.status.${status}`, { defaultValue: status });
  const chooserText = useMemo(() => phoneNumberChooserText(t), [t]);
  const hasNumber = Boolean(numbers.data?.phoneNumbers.length);
  const numberApi = useMemo(() => phoneNumberChooserApi(hasNumber, {}), [hasNumber]);
  const confirmResolver = useRef<((answer: boolean) => void) | null>(null);
  const confirmClaim = (number: AvailableNumberSummary) => new Promise<boolean>((resolve) => {
    confirmResolver.current = resolve;
    setConfirming(number);
  });
  const answerConfirm = (answer: boolean) => {
    const resolve = confirmResolver.current;
    confirmResolver.current = null;
    setConfirming(null);
    resolve?.(answer);
  };
  const normalizedConnect = normalizePhoneNumber(connectNumber);

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex flex-col gap-1"><h1 className="type-page-title">{t("phoneManagement.title")}</h1><p className="type-body-muted">{t("phoneManagement.description")}</p></div>
      <Tabs onValueChange={(value) => setTab(value as (typeof TABS)[number])} value={tab}>
        <TabsList>
          {TABS.map((name) => <TabsTrigger key={name} value={name}>{t(`phoneManagement.tabs.${name}`)}</TabsTrigger>)}
        </TabsList>

        <TabsContent className="flex flex-col gap-4" value="myNumbers">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input aria-label={t("phoneManagement.table.search")} className="w-full sm:max-w-xs" onChange={(event) => { setSearch(event.target.value); setPageIndex(0); }} placeholder={t("phoneManagement.table.search")} value={search} />
            <Select items={[{ value: "", label: t("phoneManagement.table.allStatuses") }, ...Array.from(new Set((numbers.data?.phoneNumbers ?? []).map((n) => n.status))).map((value) => ({ value, label: statusLabel(value) }))]} onValueChange={(value) => setStatusFilter(typeof value === "string" ? value : "")} value={statusFilter}>
              <SelectTrigger aria-label={t("phoneManagement.table.allStatuses")} className="w-full sm:w-48"><SelectValue /></SelectTrigger>
              <SelectContent><SelectGroup>{[{ value: "", label: t("phoneManagement.table.allStatuses") }, ...Array.from(new Set((numbers.data?.phoneNumbers ?? []).map((n) => n.status))).map((value) => ({ value, label: statusLabel(value) }))].map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectGroup></SelectContent>
            </Select>
          </div>
          <TableCard>
            <Table className="w-full table-fixed"><colgroup><col className="w-44" /><col className="w-24" /><col className="w-24" /><col className="w-24" /><col className="w-36" /><col className="w-28" /><col className="w-36" /></colgroup>
              <TableHeader><TableRow><TableHead>{t("phoneManagement.table.number")}</TableHead><TableHead>{t("phoneManagement.table.country")}</TableHead><TableHead>{t("phoneManagement.table.provider")}</TableHead><TableHead>{t("phoneManagement.table.status")}</TableHead><TableHead>{t("phoneManagement.table.agent")}</TableHead><TableHead>{t("phoneManagement.table.created")}</TableHead><TableHead>{t("phoneManagement.table.lastCall")}</TableHead></TableRow></TableHeader>
              <TableBody aria-busy={numbers.isLoading || undefined}>
                {numbers.isLoading ? <ContactRowsSkeleton rows={5} /> : null}
                {!numbers.isLoading && pageRows.map((number) => <TableRow className="cursor-pointer" key={number.id} onClick={() => setSelectedId(number.id)}>
                  <TableCell className="tabular-nums">{formatPhoneNumberDisplay(number.e164)}</TableCell>
                  <TableCell>{number.e164.slice(0, 3)}</TableCell>
                  <TableCell>{number.carrier}</TableCell>
                  <TableCell><Badge variant="secondary">{statusLabel(number.status)}</Badge></TableCell>
                  <TableCell>{(agents.data ?? []).find((agent) => agent.id === number.agentId)?.name ?? "—"}</TableCell>
                  <TableCell>{formatDateTime(number.createdAt, i18n.language, { dateStyle: "medium" })}</TableCell>
                  <TableCell>{number.forwardingDetectedAt ? formatDateTime(number.forwardingDetectedAt, i18n.language, { dateStyle: "medium", timeStyle: "short" }) : t("phoneManagement.note.noLastCall")}</TableCell>
                </TableRow>)}
                {!numbers.isLoading && !pageRows.length ? <TableRow><TableCell className="h-24 text-center" colSpan={7}>{t("phoneManagement.table.empty")}</TableCell></TableRow> : null}
              </TableBody>
            </Table>
          </TableCard>
          <div className="flex items-center justify-between gap-2"><span className="type-body-muted">{Math.min(pageIndex * pageSize + 1, filtered.length)}-{Math.min((pageIndex + 1) * pageSize, filtered.length)} / {filtered.length}</span><div className="flex gap-2"><Button disabled={pageIndex === 0} onClick={() => setPageIndex((value) => value - 1)} size="sm" variant="outline">‹</Button><Button disabled={(pageIndex + 1) * pageSize >= filtered.length} onClick={() => setPageIndex((value) => value + 1)} size="sm" variant="outline">›</Button></div></div>
          {selected ? <Card><CardContent className="flex flex-col gap-3">
            <h2 className="type-section-title">{t("phoneManagement.detail.title")}: {formatPhoneNumberDisplay(selected.e164)}</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              <div><span className="type-meta">{t("phoneManagement.detail.monthlyPrice")}</span><p className="type-body">{selected.monthlyPriceCents === null ? t("phoneManagement.detail.included") : `${(selected.monthlyPriceCents / 100).toFixed(2)}`}</p></div>
              <div><span className="type-meta">{t("phoneManagement.detail.capabilities")}</span><p className="type-body">{selected.voiceEnabled ? t("phoneManagement.detail.voice") : ""}{selected.smsEnabled ? ` · ${t("phoneManagement.detail.sms")}` : ""}</p></div>
              <div><span className="type-meta">{t("phoneManagement.detail.forwarding")}</span><p className="type-body">{forwarding.data ? statusLabel(forwarding.data.status) : "—"}</p></div>
              <div><span className="type-meta">{t("phoneManagement.configuration.providerReference")}</span><p className="type-body">{selected.providerPhoneId ?? t("phoneManagement.configuration.notAvailable")}</p></div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button nativeButton={false} render={<Link href={`/agents/${selected.agentId}/channels/phone`} />} variant="outline">{t("phoneManagement.routing.openAgent")}</Button>
              <Button disabled={!business || !["business_owner", "business_admin"].includes(business.role)} onClick={() => setReleaseId(selected.id)} variant="destructive">{t("phoneManagement.detail.release")}</Button>
            </div>
          </CardContent></Card> : null}
        </TabsContent>

        <TabsContent value="connect">
          <Card><CardContent className="flex flex-col gap-5">
            <h2 className="type-section-title">{t("phoneManagement.connect.title")}</h2>
            <ol className="flex flex-col gap-3">
              <li><span className="type-item-title">1. {t("phoneManagement.connect.step1")}</span><p className="type-body-muted">{t("phoneManagement.connect.step1Description")}</p><Input aria-label={t("phoneManagement.connect.step1")} className="mt-2 w-full sm:max-w-sm" onChange={(event) => setConnectNumber(event.target.value)} placeholder="+14165550123" value={connectNumber} />{connectNumber && !normalizedConnect ? <p className="type-body text-destructive">{t("phoneManagement.connect.unknownNumber")}</p> : null}{normalizedConnect ? <p className="type-body">{formatPhoneNumberDisplay(normalizedConnect)}</p> : null}</li>
              <li><span className="type-item-title">2. {t("phoneManagement.connect.step2")}</span><p className="type-body-muted">{t("phoneManagement.connect.step2Description")}</p></li>
              <li><span className="type-item-title">3. {t("phoneManagement.connect.step3")}</span><p className="type-body-muted">{t("phoneManagement.connect.step3Description")}</p><p className="type-body">{selected ? formatPhoneNumberDisplay(selected.e164) : t("phoneManagement.connect.noDestination")}</p>{!selected ? <Button className="mt-2" onClick={() => setChooserOpen(true)}>{t("phoneManagement.connect.getDestination")}</Button> : null}</li>
              <li><span className="type-item-title">4. {t("phoneManagement.connect.step4")}</span><p className="type-body-muted">{t("phoneManagement.connect.step4Description")}</p>{selected ? <p className="type-body tabular-nums">{formatPhoneNumberDisplay(selected.e164)}</p> : null}</li>
              <li><span className="type-item-title">5. {t("phoneManagement.connect.step5")}</span><p className="type-body-muted">{t("phoneManagement.connect.step5Description")}</p><p className="type-body">{forwarding.data ? `${statusLabel(forwarding.data.status)} · ${forwarding.data.note ?? ""}` : "—"}</p>{forwarding.data?.forwardedFrom ? <p className="type-body">{t("phoneManagement.connect.detectedFrom")}: {formatPhoneNumberDisplay(forwarding.data.forwardedFrom)}</p> : null}<p className="type-body-muted">{t("phoneManagement.connect.manualNote")}</p><Button className="mt-2" disabled={confirmForwarding.isPending || !selected} onClick={() => confirmForwarding.mutate()}>{t("phoneManagement.connect.confirmManual")}</Button></li>
            </ol>
            <p className="type-body-muted">{t("phoneManagement.note.firstNumberIncluded")}</p>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="getNew">
          <Card><CardContent className="flex flex-col gap-3"><h2 className="type-section-title">{t("phoneManagement.getNew.title")}</h2><p className="type-body-muted">{t("phoneManagement.getNew.intro")}</p><p className="type-body-muted">{t("phoneManagement.note.firstNumberIncluded")}</p><Button className="self-start" onClick={() => setChooserOpen(true)}>{t("phoneManagement.tabs.getNew")}</Button></CardContent></Card>
        </TabsContent>

        <TabsContent value="routing">
          <Card><CardContent className="flex flex-col gap-3">
            <h2 className="type-section-title">{t("phoneManagement.routing.title")}</h2><p className="type-body-muted">{t("phoneManagement.routing.description")}</p>
            {(numbers.data?.phoneNumbers ?? []).map((number) => <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2" key={number.id}><span className="tabular-nums">{formatPhoneNumberDisplay(number.e164)}</span><Select items={(agents.data ?? []).map((agent) => ({ value: agent.id, label: agent.name }))} onValueChange={(value) => { if (typeof value === "string") assign.mutate({ id: number.id, agentId: value }); }} value={number.agentId}><SelectTrigger className="w-full sm:w-48"><SelectValue /></SelectTrigger><SelectContent><SelectGroup>{(agents.data ?? []).map((agent) => <SelectItem key={agent.id} value={agent.id}>{agent.name}</SelectItem>)}</SelectGroup></SelectContent></Select></div>)}
            {!numbers.data?.phoneNumbers.length ? <p className="type-body-muted">{t("phoneManagement.routing.noNumbers")}</p> : null}
            <p className="type-body-muted">{t("phoneManagement.routing.telnyxNote")}</p>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="activity">
          <Card><CardContent className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="type-section-title">{t("phoneManagement.activity.title")}</h2><Select items={(numbers.data?.phoneNumbers ?? []).map((number) => ({ value: number.id, label: formatPhoneNumberDisplay(number.e164) }))} onValueChange={(value) => { if (typeof value === "string") setSelectedId(value); }} value={selected?.id ?? ""}><SelectTrigger className="w-full sm:w-56"><SelectValue /></SelectTrigger><SelectContent><SelectGroup>{(numbers.data?.phoneNumbers ?? []).map((number) => <SelectItem key={number.id} value={number.id}>{formatPhoneNumberDisplay(number.e164)}</SelectItem>)}</SelectGroup></SelectContent></Select></div>
            <p className="type-body-muted">{t("phoneManagement.activity.description")}</p>
            {activity.data?.events.map((event) => <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2" key={event.id}><span className="type-body"><Badge variant="secondary">{t(`phoneManagement.activity.${event.type}`)}</Badge> {event.title}{event.detail ? ` · ${event.detail}` : ""}</span><span className="type-meta">{formatDateTime(event.at, i18n.language, { dateStyle: "medium", timeStyle: "short" })}</span></div>)}
            {activity.data?.events.length === 0 ? <p className="type-body-muted">{t("phoneManagement.activity.empty")}</p> : null}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="configuration">
          <Card><CardContent className="flex flex-col gap-3">
            <h2 className="type-section-title">{t("phoneManagement.configuration.title")}</h2><p className="type-body-muted">{t("phoneManagement.configuration.description")}</p>
            {numbers.data?.phoneNumbers.map((number) => <div className="flex flex-col gap-1 rounded-lg border px-3 py-2" key={number.id}><span className="type-item-title tabular-nums">{formatPhoneNumberDisplay(number.e164)}</span><div className="grid gap-1 sm:grid-cols-2"><span className="type-body">{t("phoneManagement.configuration.carrier")}: {number.carrier}</span><span className="type-body">{t("phoneManagement.configuration.webhookStatus")}: {number.webhookStatus ?? t("phoneManagement.configuration.notAvailable")}</span><span className="type-body">{t("phoneManagement.configuration.lastSync")}: {number.lastWebhookSyncAt ? formatDateTime(number.lastWebhookSyncAt, i18n.language, { dateStyle: "medium", timeStyle: "short" }) : t("phoneManagement.configuration.notAvailable")}</span><span className="type-body">{t("phoneManagement.configuration.lastError")}: {number.lastWebhookError ?? t("phoneManagement.configuration.notAvailable")}</span></div></div>)}
            {!numbers.data?.phoneNumbers.length ? <p className="type-body-muted">{t("phoneManagement.configuration.noNumbers")}</p> : null}
          </CardContent></Card>
        </TabsContent>
        {TABS.filter((name) => name !== tab).map((name) => <TabsContent key={name} value={name} />)}
      </Tabs>

      <Dialog onOpenChange={setChooserOpen} open={chooserOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{t("phoneManagement.getNew.title")}</DialogTitle></DialogHeader>
          <PhoneNumberChooser
            {...numberApi}
            {...chooserText}
            businessId={businessId}
            confirmClaim={confirmClaim}
            onClaimed={() => { setChooserOpen(false); refresh(); toast.success(t("phoneManagement.getNew.claimed")); }}
          />
        </DialogContent>
      </Dialog>
      <ConfirmActionDialog cancelLabel="Cancel" confirmLabel={t("phoneManagement.getNew.review")} description={t("phoneManagement.getNew.reviewDescription")} onConfirm={() => answerConfirm(true)} onOpenChange={(open) => { if (!open) answerConfirm(false); }} open={Boolean(confirming)} title={`${confirming ? formatPhoneNumberDisplay(confirming.e164) : ""}`} />
      <ConfirmActionDialog cancelLabel={t("phoneManagement.common:cancel", { defaultValue: "Cancel" })} confirmLabel={t("phoneManagement.detail.releaseConfirm")} description={t("phoneManagement.detail.releaseDescription")} onConfirm={async () => { if (releaseId) await release.mutateAsync(releaseId); }} onOpenChange={(open) => { if (!open) setReleaseId(null); }} open={Boolean(releaseId)} title={t("phoneManagement.detail.releaseTitle")} confirmVariant="destructive" />
    </div>
  );
}
