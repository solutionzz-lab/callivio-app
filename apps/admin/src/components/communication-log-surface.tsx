"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ContactRowsSkeleton } from "@/components/loading-skeletons";
import { useActiveBusiness } from "@/hooks/use-active-business";
import { formatDateTime } from "@/lib/locale";
import { requestJson } from "@/lib/request-json";

type RecordRow = {
  id: string;
  channel: string;
  direction: string;
  status: string;
  providerStatus: string | null;
  providerMessageId: string | null;
  senderRole: string | null;
  createdAt: string;
  contactId: string | null;
  contactName: string | null;
  contactPhone: string | null;
  visitorName: string | null;
  body?: string;
};
type Response = { records: RecordRow[]; pagination: { total: number; hasNext: boolean } };

/** Real message records; message bodies are returned only for admins. */
export function CommunicationLogSurface() {
  const { i18n, t } = useTranslation("settings");
  const { business } = useActiveBusiness();
  const [search, setSearch] = useState("");
  const [channel, setChannel] = useState("");
  const [status, setStatus] = useState("");
  const [direction, setDirection] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [pageIndex, setPageIndex] = useState(0);
  const pageSize = 20;
  const query = useQuery({
    queryKey: ["communication-log", business?.businessId, search, channel, status, direction, from, to, pageIndex],
    queryFn: () => {
      const params = new URLSearchParams({ businessId: business!.businessId, limit: String(pageSize), offset: String(pageIndex * pageSize) });
      if (search.trim()) params.set("search", search.trim());
      if (channel) params.set("channel", channel);
      if (status) params.set("status", status);
      if (direction) params.set("direction", direction);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      return requestJson<Response>(`/api/communication-log?${params}`);
    },
    enabled: Boolean(business),
  });
  const rows = query.data?.records ?? [];
  const total = query.data?.pagination.total ?? 0;

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex flex-col gap-1"><h1 className="type-page-title">{t("communication.log.title")}</h1><p className="type-body-muted">{t("communication.log.description")}</p></div>
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <Input aria-label={t("communication.log.search")} className="w-full lg:max-w-xs" onChange={(event) => { setSearch(event.target.value); setPageIndex(0); }} placeholder={t("communication.log.search")} value={search} />
        <Input aria-label={t("communication.log.allChannels")} className="w-full lg:w-32" onChange={(event) => { setChannel(event.target.value); setPageIndex(0); }} placeholder={t("communication.log.allChannels")} value={channel} />
        <Input aria-label={t("communication.log.allStatuses")} className="w-full lg:w-32" onChange={(event) => { setStatus(event.target.value); setPageIndex(0); }} placeholder={t("communication.log.allStatuses")} value={status} />
        <Select items={[{ value: "", label: t("communication.log.allDirections") }, { value: "inbound", label: t("communication.log.inbound") }, { value: "outbound", label: t("communication.log.outbound") }]} onValueChange={(value) => { setDirection(typeof value === "string" ? value : ""); setPageIndex(0); }} value={direction}>
          <SelectTrigger aria-label={t("communication.log.allDirections")} className="w-full lg:w-44"><SelectValue /></SelectTrigger>
          <SelectContent><SelectGroup>{[{ value: "", label: t("communication.log.allDirections") }, { value: "inbound", label: t("communication.log.inbound") }, { value: "outbound", label: t("communication.log.outbound") }].map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectGroup></SelectContent>
        </Select>
        <Input aria-label={t("communication.log.from")} className="w-full lg:w-36" onChange={(event) => setFrom(event.target.value)} type="date" value={from} />
        <Input aria-label={t("communication.log.to")} className="w-full lg:w-36" onChange={(event) => setTo(event.target.value)} type="date" value={to} />
      </div>
      {query.isError ? <Card><CardContent className="type-body text-destructive" role="alert">{t("communication.log.failed")}</CardContent></Card> : null}
      <TableCard>
        <Table className="w-full table-fixed"><colgroup><col className="w-36" /><col className="w-40" /><col className="w-24" /><col className="w-24" /><col className="w-28" /><col className="w-1/3" /></colgroup>
          <TableHeader><TableRow><TableHead>{t("communication.log.date")}</TableHead><TableHead>{t("communication.log.recipient")}</TableHead><TableHead>{t("communication.log.channel")}</TableHead><TableHead>{t("communication.log.type")}</TableHead><TableHead>{t("communication.log.statusColumn")}</TableHead><TableHead>{t("communication.log.providerRef")}</TableHead></TableRow></TableHeader>
          <TableBody aria-busy={query.isLoading || undefined}>
            {query.isLoading ? <ContactRowsSkeleton rows={5} /> : null}
            {!query.isLoading && rows.map((row) => <TableRow key={row.id}>
              <TableCell>{formatDateTime(row.createdAt, i18n.language, { dateStyle: "medium", timeStyle: "short" })}</TableCell>
              <TableCell>{row.contactId ? <Button nativeButton={false} render={<Link href={`/contacts/${row.contactId}`} />} variant="link">{row.contactName ?? row.contactPhone ?? "—"}</Button> : row.visitorName ?? row.contactPhone ?? "—"}</TableCell>
              <TableCell>{row.channel}</TableCell>
              <TableCell>{row.senderRole === "compliance" ? "STOP/HELP" : row.direction === "inbound" ? t("communication.log.inbound") : t("communication.log.outbound")}</TableCell>
              <TableCell>{row.providerStatus ?? row.status}</TableCell>
              <TableCell className="truncate">{row.providerMessageId ?? (row.body ? t("communication.log.restricted") : "—")}</TableCell>
            </TableRow>)}
            {!query.isLoading && !rows.length ? <TableRow><TableCell className="h-24 text-center" colSpan={6}><EmptyState title={t("communication.log.empty")} /></TableCell></TableRow> : null}
          </TableBody>
        </Table>
      </TableCard>
      <div className="flex items-center justify-between gap-2"><span className="type-body-muted">{Math.min(pageIndex * pageSize + 1, total)}-{Math.min((pageIndex + 1) * pageSize, total)} / {total}</span><div className="flex gap-2"><Button disabled={pageIndex === 0} onClick={() => setPageIndex((value) => value - 1)} size="sm" variant="outline">‹</Button><Button disabled={!query.data?.pagination.hasNext} onClick={() => setPageIndex((value) => value + 1)} size="sm" variant="outline">›</Button></div></div>
    </div>
  );
}
