"use client";

import { requestJson } from "@/lib/request-json";
import { useActiveBusiness } from "@/hooks/use-active-business";
import { subscribeRealtimeQuery } from "@/lib/realtime-query";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  flexRender,
  useTable,
  type ColumnDef,
  type PaginationState,
} from "@tanstack/react-table";
import { Download, Ellipsis, Pencil, RotateCcw, ShieldBan, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { keepPreviousForBusiness } from "@/lib/keep-previous-for-business";

import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { EditContactDialog } from "@/components/edit-contact-dialog";
import { NewContactButton } from "@/components/new-contact-dialog";
import { DataTablePagination, paginationFeatures, useDataTablePaginationLabels } from "@/components/data-table/pagination";
import { PageHeader } from "@/components/page-header";
import { ContactRowsSkeleton, DataTablePaginationSkeleton } from "@/components/loading-skeletons";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TableActionsColumn, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ContactChannelIcons } from "@/components/contact-channel-icons";
import { getChannelLabel, getContactChannels, getContactDisplayName, getContactSecondaryDetails } from "@/lib/contact-display";
import { formatDateTime } from "@/lib/locale";
import { cn } from "@/lib/utils";
import { useTelemetry } from "@/components/product-analytics";
import { Status } from "@/components/ui/status";
import { CONTACT_STATUS_VARIANTS } from "@/lib/status-variants";
import { LEAD_STAGES } from "@Callivio/shared";

type Contact = {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  channels?: string[];
  operatorBlockedAt: string | null;
  createdAt: string;
  updatedAt: string;
  lastInteractionAt?: string;
  callCount: number;
  messageCount: number;
  appointmentCount: number;
  leadStatus?: string | null;
  archivedAt?: string | null;
  followUpAt?: string | null;
};
type PendingBlock = { contact: Contact; nextBlocked: boolean };

export function LiveContactsSurface({ segment, leadStatus, title }: { segment?: string | undefined; leadStatus?: string | undefined; title?: string | undefined } = {}) {
  const { i18n, t } = useTranslation("contacts");
  const paginationLabels = useDataTablePaginationLabels("contacts");
  const router = useRouter();
  const telemetry = useTelemetry();
  const queryClient = useQueryClient();
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
  const [pendingBlock, setPendingBlock] = useState<PendingBlock | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Contact | null>(null);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [search, setSearch] = useState("");
  const [stage, setStage] = useState<string>(leadStatus ?? "");
  const [sort, setSort] = useState("recent");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const leadLabel = useCallback((stageId: string) => stageId === "unset" ? t("crm.stages.unset") : t(`crm.stages.${stageId}`), [t]);
  const querySuffix = [
    segment ? `segment=${encodeURIComponent(segment)}` : "",
    (stage || leadStatus) ? `leadStatus=${encodeURIComponent((stage || leadStatus) ?? "")}` : "",
    search.trim() ? `search=${encodeURIComponent(search.trim())}` : "",
    sort !== "recent" ? `sort=${encodeURIComponent(sort)}` : "",
    from ? `from=${encodeURIComponent(from)}` : "",
    to ? `to=${encodeURIComponent(to)}` : "",
  ].filter(Boolean).join("&");
  const { businesses, business } = useActiveBusiness();
  const contacts = useQuery({
    queryKey: ["contacts", business?.businessId, pagination.pageIndex, pagination.pageSize, segment, stage || leadStatus, search, sort, from, to],
    queryFn: () => requestJson<{ contacts: Contact[]; pagination: { total: number } }>(`/api/contacts?businessId=${encodeURIComponent(business!.businessId)}&limit=${pagination.pageSize}&offset=${pagination.pageIndex * pagination.pageSize}${querySuffix ? `&${querySuffix}` : ""}`),
    enabled: Boolean(business),
    // Keep the current rows on screen while the next page loads.
    placeholderData: keepPreviousForBusiness(business?.businessId),
  });
  const updateBlock = useMutation({
    mutationFn: ({ contact, nextBlocked }: PendingBlock) => requestJson(`/api/contacts/${encodeURIComponent(contact.id)}?businessId=${encodeURIComponent(business!.businessId)}`, { method: "PATCH", body: JSON.stringify({ smsBlocked: nextBlocked }) }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["contacts", business?.businessId] }),
  });
  const exportCsv = useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/contacts/export?businessId=${encodeURIComponent(business!.businessId)}${querySuffix ? `&${querySuffix}` : ""}`, { credentials: "same-origin" });
      if (!response.ok) throw new Error(t("crm.filters.exportFailed"));
      const url = URL.createObjectURL(await response.blob());
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "contacts.csv";
      anchor.click();
      URL.revokeObjectURL(url);
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : t("crm.filters.exportFailed")),
  });
  const restore = useMutation({
    mutationFn: (contact: Contact) => requestJson(`/api/contacts/${encodeURIComponent(contact.id)}?businessId=${encodeURIComponent(business!.businessId)}`, { method: "PATCH", body: JSON.stringify({ archived: false }) }),
    onSuccess: () => { toast.success(t("crm.restored")); void queryClient.invalidateQueries({ queryKey: ["contacts", business?.businessId] }); },
  });
  const remove = useMutation({
    onError: error => toast.error(error instanceof Error ? error.message : t("table.actions.deleteFailed")),
    mutationFn: (contact: Contact) => requestJson(`/api/contacts/${encodeURIComponent(contact.id)}?businessId=${encodeURIComponent(business!.businessId)}`, { method: "DELETE" }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["contacts", business?.businessId] }),
  });

  useEffect(() => {
    if (!business?.businessId) return;
    return subscribeRealtimeQuery(queryClient, business?.businessId, ["contacts", business?.businessId], ["call.completed", "message.upserted", "conversation.updated"]);
  }, [business?.businessId, queryClient]);

  const loading = businesses.isLoading || contacts.isLoading;
  const rows = contacts.data?.contacts ?? [];
  const total = contacts.data?.pagination.total ?? 0;
  const canMutate = business ? ["business_owner", "business_admin"].includes(business.role) : false;

  useEffect(() => {
    if (!contacts.data) return;
    setPagination((current) => {
      const finalPage = Math.max(0, Math.ceil(total / current.pageSize) - 1);
      return current.pageIndex > finalPage ? { ...current, pageIndex: finalPage } : current;
    });
  }, [total, contacts.data]);

  const columns = useMemo<Array<ColumnDef<typeof paginationFeatures, Contact>>>(() => [
    {
      id: "contact",
      accessorFn: (contact) => getContactDisplayName(contact, i18n.language, t),
      header: () => t("table.contact"),
      cell: ({ row }) => {
        const details = getContactSecondaryDetails(row.original, i18n.language);
        return <div className="flex min-w-0 flex-col gap-1"><div className="flex min-w-0 items-center gap-2"><span className="ph-mask truncate type-item-title">{getContactDisplayName(row.original, i18n.language, t)}</span>{row.original.operatorBlockedAt ? <Status variant={CONTACT_STATUS_VARIANTS.blocked}>{t("table.status.blocked")}</Status> : null}{row.original.leadStatus ? <Status>{leadLabel(row.original.leadStatus)}</Status> : null}{row.original.archivedAt ? <Status>{t("crm.archived")}</Status> : null}</div>{details.length ? <div className="ph-no-capture flex min-w-0 flex-col">{details.map((detail) => <span className="truncate type-body-muted" key={detail} title={detail}>{detail}</span>)}</div> : null}<span className="type-body-muted">{t("crm.filters.sortCreated")}: {formatDateTime(row.original.createdAt, i18n.language, { dateStyle: "medium" })}</span></div>;
      },
    },
    {
      id: "channels",
      accessorFn: (contact) => getContactChannels(contact.channels).map((channel) => getChannelLabel(channel, t)).join(" "),
      header: () => t("table.channels"),
      cell: ({ row }) => <ContactChannelIcons channels={row.original.channels} />,
    },
    {
      id: "activity",
      accessorFn: (contact) => `${contact.messageCount} ${contact.callCount}`,
      header: () => t("table.activity"),
      cell: ({ row }) => <div className="flex min-w-0 flex-wrap gap-2 type-body"><Badge variant="secondary">{t("table.messages", { count: row.original.messageCount })}</Badge><Badge variant="secondary">{t("table.calls", { count: row.original.callCount })}</Badge></div>,
    },
    {
      id: "appointments",
      accessorKey: "appointmentCount",
      header: () => <span className="block text-center">{t("table.appointments")}</span>,
      cell: ({ row }) => <span className="block text-center">{row.original.appointmentCount}</span>,
    },
    {
      id: "lastInteraction",
      accessorKey: "lastInteractionAt",
      header: () => <span className="block text-right">{t("table.lastInteraction")}</span>,
      cell: ({ row }) => <span className="block truncate text-right type-body-muted">{formatDateTime(row.original.lastInteractionAt ?? row.original.updatedAt, i18n.language, { dateStyle: "medium", timeStyle: "short" })}</span>,
    },
    {
      id: "actions",
      header: () => null,
      cell: ({ row }) => (
        <div className="flex justify-end" data-slot="data-table-row-actions"><DropdownMenu>
          <DropdownMenuTrigger render={<Button aria-label={t("table.actions.moreOptions")} size="icon-sm" variant="ghost" />}><Ellipsis /></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem disabled={!canMutate} onClick={() => setEditing(row.original)}><Pencil />{t("table.actions.editContact")}</DropdownMenuItem>
            <DropdownMenuItem disabled={!canMutate} onClick={() => setPendingBlock({ contact: row.original, nextBlocked: !row.original.operatorBlockedAt })}>{row.original.operatorBlockedAt ? <ShieldCheck /> : <ShieldBan />}{row.original.operatorBlockedAt ? t("table.actions.unblockContact") : t("table.actions.blockContact")}</DropdownMenuItem>
            {row.original.archivedAt ? <DropdownMenuItem disabled={!canMutate} onClick={() => restore.mutate(row.original)}><RotateCcw />{t("crm.restore")}</DropdownMenuItem> : <DropdownMenuItem disabled={!canMutate} onClick={() => setPendingDelete(row.original)} variant="destructive"><Trash2 />{t("table.actions.deleteContact")}</DropdownMenuItem>}
          </DropdownMenuContent>
        </DropdownMenu></div>
      ),
    },
  ], [canMutate, i18n.language, t, leadLabel, restore]);

  // An empty table drops its minimum width, so its message stays centered instead of scrolling sideways; below the lg breakpoint, where the sidebar leaves too little room for its headers, it hides them too.
  const hasRows = loading || rows.length > 0;
  const table = useTable({ features: paginationFeatures, columns, data: rows, manualPagination: true, rowCount: total, onPaginationChange: setPagination, state: { pagination } });

  return (
    <div className="flex flex-1 flex-col gap-6">
      <PageHeader actions={business ? <NewContactButton businessId={business.businessId} canCreate={canMutate} /> : null} title={title ?? t("page.title")} />
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <Input aria-label={t("crm.filters.search")} className="w-full lg:max-w-xs" onChange={(event) => setSearch(event.target.value)} placeholder={t("crm.filters.search")} value={search} />
        <Select items={[{ value: "", label: t("crm.filters.allStages") }, ...LEAD_STAGES.map((value) => ({ value, label: leadLabel(value) })), { value: "unset", label: leadLabel("unset") }]} onValueChange={(value) => setStage(typeof value === "string" ? value : "")} value={stage}>
          <SelectTrigger aria-label={t("crm.filters.allStages")} className="w-full lg:w-44"><SelectValue /></SelectTrigger>
          <SelectContent><SelectGroup>{[{ value: "", label: t("crm.filters.allStages") }, ...LEAD_STAGES.map((value) => ({ value, label: leadLabel(value) })), { value: "unset", label: leadLabel("unset") }].map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectGroup></SelectContent>
        </Select>
        <Select items={[{ value: "recent", label: t("crm.filters.sortRecent") }, { value: "name", label: t("crm.filters.sortName") }, { value: "created", label: t("crm.filters.sortCreated") }, { value: "calls", label: t("crm.filters.sortCalls") }]} onValueChange={(value) => setSort(typeof value === "string" ? value : "recent")} value={sort}>
          <SelectTrigger aria-label={t("crm.filters.sort")} className="w-full lg:w-44"><SelectValue /></SelectTrigger>
          <SelectContent><SelectGroup>{[{ value: "recent", label: t("crm.filters.sortRecent") }, { value: "name", label: t("crm.filters.sortName") }, { value: "created", label: t("crm.filters.sortCreated") }, { value: "calls", label: t("crm.filters.sortCalls") }].map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectGroup></SelectContent>
        </Select>
        <Input aria-label={t("crm.filters.from")} className="w-full lg:w-40" onChange={(event) => setFrom(event.target.value)} title={t("crm.filters.from")} type="date" value={from} />
        <Input aria-label={t("crm.filters.to")} className="w-full lg:w-40" onChange={(event) => setTo(event.target.value)} title={t("crm.filters.to")} type="date" value={to} />
        <Button className="w-full lg:w-auto" disabled={!business || exportCsv.isPending} onClick={() => exportCsv.mutate()} variant="outline"><Download />{t("crm.filters.export")}</Button>
      </div>
      <TableCard>
        <Table className={cn("w-full table-fixed", hasRows && "min-w-[52rem]")}>
          <colgroup><col className="w-[45%]" /><col className="w-[20%]" /><col className="w-[35%]" /><col className="w-36" /><col className="w-48" /><TableActionsColumn /></colgroup>
          <TableHeader empty={!hasRows}>{table.getHeaderGroups().map((group) => <TableRow key={group.id}>{group.headers.map((header) => <TableHead className={cn(header.column.id === "lastInteraction" || header.column.id === "actions" ? "text-right" : header.column.id === "contact" ? "min-w-[12rem]" : header.column.id === "channels" ? "min-w-[8rem]" : header.column.id === "activity" ? "min-w-[10rem]" : header.column.id === "appointments" ? "min-w-[7rem] text-center" : undefined, !hasRows && "min-w-0")} key={header.id}>{header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}</TableHead>)}</TableRow>)}</TableHeader>
          <TableBody aria-busy={loading || undefined}>
            {loading ? <ContactRowsSkeleton rows={Math.min(pagination.pageSize, 10)} /> : null}
            {loading ? null : table.getRowModel().rows.map((row) => <TableRow className="cursor-pointer" key={row.id} onClick={() => { if (business) telemetry.track("web.contacts.contact_opened", { businessId: business.businessId, contactId: row.original.id }); router.push(`/contacts/${row.original.id}`); }}>{row.getAllCells().map((cell) => <TableCell className={cell.column.id === "lastInteraction" ? "min-w-[11rem] max-w-0 whitespace-nowrap text-right" : cell.column.id === "actions" ? "w-16 text-right" : cell.column.id === "contact" ? "min-w-[12rem]" : cell.column.id === "channels" ? "min-w-[8rem]" : cell.column.id === "activity" ? "min-w-[10rem]" : cell.column.id === "appointments" ? "min-w-[7rem] text-center" : undefined} key={cell.id} onClick={cell.column.id === "actions" ? (event) => event.stopPropagation() : undefined}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>)}</TableRow>)}
            {!loading && table.getRowModel().rows.length === 0 ? <TableRow><TableCell className="h-24 text-center whitespace-normal text-muted-foreground" colSpan={6}>{t("table.empty")}</TableCell></TableRow> : null}
          </TableBody>
        </Table>
      </TableCard>
      {loading ? <DataTablePaginationSkeleton rowsPerPage={paginationLabels.rowsPerPage} /> : <DataTablePagination labels={paginationLabels} table={table} />}
      {business ? <EditContactDialog businessId={business.businessId} contact={editing} onOpenChange={(open) => { if (!open) setEditing(null); }} /> : null}
      <ConfirmActionDialog
        cancelLabel={t("table.actions.blockCancel")}
        confirmLabel={pendingBlock?.nextBlocked ? t("table.actions.blockConfirm") : t("table.actions.unblockConfirm")}
        confirmVariant={pendingBlock?.nextBlocked ? "destructive" : "default"}
        description={pendingBlock?.nextBlocked ? t("table.actions.blockDescription") : t("table.actions.unblockDescription")}
        onConfirm={async () => { if (pendingBlock) await updateBlock.mutateAsync(pendingBlock); }}
        onOpenChange={(open) => { if (!open && !updateBlock.isPending) setPendingBlock(null); }}
        open={Boolean(pendingBlock)}
        pending={updateBlock.isPending}
        title={pendingBlock?.nextBlocked ? t("table.actions.blockTitle") : t("table.actions.unblockTitle")}
      />
      <ConfirmActionDialog confirmVariant="destructive" cancelLabel={t("table.actions.deleteCancel")} confirmLabel={t("table.actions.deleteConfirm")} description={t("table.actions.deleteDescription")} onConfirm={async () => { if (pendingDelete) await remove.mutateAsync(pendingDelete); }} onOpenChange={(open) => { if (!open && !remove.isPending) setPendingDelete(null); }} open={Boolean(pendingDelete)} pending={remove.isPending} title={t("table.actions.deleteTitle")} />
    </div>
  );
}
