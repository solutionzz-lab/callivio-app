"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { BillingSectionNav } from "@/components/billing-section-nav";
import { formatMoney } from "@/components/billing-spending-cap";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ContactRowsSkeleton } from "@/components/loading-skeletons";
import { useActiveBusiness } from "@/hooks/use-active-business";
import { formatDateTime, intlLocale } from "@/lib/locale";
import { requestJson } from "@/lib/request-json";

type Transaction = {
  id: string;
  kind: string;
  sourceId: string;
  status: string;
  amountCents: number;
  refundedAmountCents: number;
  currency: string;
  description: string | null;
  invoiceUrl: string | null;
  occurredAt: string;
};

/** Real provider-confirmed orders and refunds, never locally generated invoices. */
export function BillingInvoicesSurface() {
  const { i18n, t } = useTranslation("settings");
  const { business } = useActiveBusiness();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [kind, setKind] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [pageIndex, setPageIndex] = useState(0);
  const pageSize = 20;
  const query = useQuery({
    queryKey: ["billing-transactions", business?.businessId, search, status, kind, from, to, pageIndex],
    queryFn: () => {
      const params = new URLSearchParams({ businessId: business!.businessId, limit: String(pageSize), offset: String(pageIndex * pageSize) });
      if (search.trim()) params.set("search", search.trim());
      if (status) params.set("status", status);
      if (kind) params.set("kind", kind);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      return requestJson<{ transactions: Transaction[]; pagination: { total: number; hasNext: boolean } }>(`/api/billing/transactions?${params}`);
    },
    enabled: Boolean(business),
  });
  const rows = query.data?.transactions ?? [];
  const total = query.data?.pagination.total ?? 0;

  return (
    <div className="flex flex-1 flex-col gap-6">
      <BillingSectionNav />
      <div className="flex flex-col gap-1"><h1 className="type-page-title">{t("billingManagement.invoices.title")}</h1><p className="type-body-muted">{t("billingManagement.invoices.description")}</p></div>
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <Input aria-label={t("billingManagement.invoices.search")} className="w-full lg:max-w-xs" onChange={(event) => { setSearch(event.target.value); setPageIndex(0); }} placeholder={t("billingManagement.invoices.search")} value={search} />
        <Select items={[{ value: "", label: t("billingManagement.invoices.allKinds") }, { value: "order", label: t("billingManagement.invoices.kindOrder") }, { value: "refund", label: t("billingManagement.invoices.kindRefund") }]} onValueChange={(value) => { setKind(typeof value === "string" ? value : ""); setPageIndex(0); }} value={kind}>
          <SelectTrigger aria-label={t("billingManagement.invoices.allKinds")} className="w-full lg:w-44"><SelectValue /></SelectTrigger>
          <SelectContent><SelectGroup>{[{ value: "", label: t("billingManagement.invoices.allKinds") }, { value: "order", label: t("billingManagement.invoices.kindOrder") }, { value: "refund", label: t("billingManagement.invoices.kindRefund") }].map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectGroup></SelectContent>
        </Select>
        <Input aria-label={t("billingManagement.invoices.allStatuses")} className="w-full lg:w-36" onChange={(event) => { setStatus(event.target.value); setPageIndex(0); }} placeholder={t("billingManagement.invoices.allStatuses")} value={status} />
        <Input aria-label={t("billingManagement.invoices.from")} className="w-full lg:w-40" onChange={(event) => setFrom(event.target.value)} type="date" value={from} />
        <Input aria-label={t("billingManagement.invoices.to")} className="w-full lg:w-40" onChange={(event) => setTo(event.target.value)} type="date" value={to} />
      </div>
      {query.isError ? <Card><CardContent className="type-body text-destructive" role="alert">{t("billingManagement.invoices.failed")}</CardContent></Card> : null}
      <TableCard>
        <Table className="w-full table-fixed"><colgroup><col className="w-40" /><col className="w-1/2" /><col className="w-32" /><col className="w-32" /><col className="w-40" /></colgroup>
          <TableHeader><TableRow><TableHead>{t("billingManagement.invoices.date")}</TableHead><TableHead>{t("billingManagement.invoices.description")}</TableHead><TableHead>{t("billingManagement.invoices.amount")}</TableHead><TableHead>{t("billingManagement.invoices.status")}</TableHead><TableHead>{t("billingManagement.invoices.invoice")}</TableHead></TableRow></TableHeader>
          <TableBody aria-busy={query.isLoading || undefined}>
            {query.isLoading ? <ContactRowsSkeleton rows={5} /> : null}
            {!query.isLoading && rows.map((row) => <TableRow key={row.id}>
              <TableCell>{formatDateTime(row.occurredAt, i18n.language, { dateStyle: "medium" })}</TableCell>
              <TableCell className="truncate">{row.description ?? row.kind}</TableCell>
              <TableCell>{formatMoney(row.amountCents - row.refundedAmountCents, row.currency || "usd", intlLocale(i18n.language))}</TableCell>
              <TableCell>{row.status}</TableCell>
              <TableCell>{row.invoiceUrl ? <a className="text-primary hover:underline" href={row.invoiceUrl} rel="noopener noreferrer" target="_blank">{t("billingManagement.invoices.open")}</a> : t("billingManagement.invoices.noInvoice")}</TableCell>
            </TableRow>)}
            {!query.isLoading && !rows.length ? <TableRow><TableCell className="h-24 text-center" colSpan={5}><EmptyState title={t("billingManagement.invoices.empty")} /></TableCell></TableRow> : null}
          </TableBody>
        </Table>
      </TableCard>
      <div className="flex items-center justify-between gap-2"><span className="type-body-muted">{Math.min(pageIndex * pageSize + 1, total)}-{Math.min((pageIndex + 1) * pageSize, total)} / {total}</span><div className="flex gap-2"><Button disabled={pageIndex === 0} onClick={() => setPageIndex((value) => value - 1)} size="sm" variant="outline">‹</Button><Button disabled={!query.data?.pagination.hasNext} onClick={() => setPageIndex((value) => value + 1)} size="sm" variant="outline">›</Button></div></div>
    </div>
  );
}
