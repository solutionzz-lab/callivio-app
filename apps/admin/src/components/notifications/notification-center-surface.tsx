"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useTranslation } from "react-i18next";

import { useNotifications } from "@/hooks/use-notifications";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ContactRowsSkeleton } from "@/components/loading-skeletons";
import { formatDateTime, intlLocale } from "@/lib/locale";
import { notificationCopy, notificationHref } from "@/components/notifications/notification-copy";

/** Full notification list over the same tenant-scoped source as the bell. */
export function NotificationCenterSurface() {
  const { i18n, t } = useTranslation("settings");
  const { t: navT } = useTranslation("nav");
  const { items, notifications, unreadCount, markAllRead, markItemRead } = useNotifications();
  const [status, setStatus] = useState("all");
  const [category, setCategory] = useState("all");
  const [pageIndex, setPageIndex] = useState(0);
  const pageSize = 20;

  const filtered = useMemo(() => items.filter((item) => {
    if (status === "unread" && item.read) return false;
    if (status === "read" && !item.read) return false;
    if (category !== "all" && item.category !== category) return false;
    return true;
  }), [items, status, category]);
  const rows = filtered.slice(pageIndex * pageSize, pageIndex * pageSize + pageSize);

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1"><h1 className="type-page-title">{t("communication.notifications.title")}</h1><p className="type-body-muted">{t("communication.notifications.description")}</p></div>
        <Button disabled={unreadCount === 0} onClick={() => markAllRead()}>{t("communication.notifications.markAll")}</Button>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Select items={[{ value: "all", label: t("communication.notifications.all") }, { value: "unread", label: t("communication.notifications.unread") }, { value: "read", label: t("communication.notifications.read") }]} onValueChange={(value) => { setStatus(typeof value === "string" ? value : "all"); setPageIndex(0); }} value={status}>
          <SelectTrigger aria-label={t("communication.notifications.status")} className="w-full sm:w-44"><SelectValue /></SelectTrigger>
          <SelectContent><SelectGroup>{[{ value: "all", label: t("communication.notifications.all") }, { value: "unread", label: t("communication.notifications.unread") }, { value: "read", label: t("communication.notifications.read") }].map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectGroup></SelectContent>
        </Select>
        <Select items={[{ value: "all", label: t("communication.notifications.all") }, { value: "action", label: t("communication.notifications.action") }, { value: "update", label: t("communication.notifications.update") }]} onValueChange={(value) => { setCategory(typeof value === "string" ? value : "all"); setPageIndex(0); }} value={category}>
          <SelectTrigger aria-label={t("communication.notifications.category")} className="w-full sm:w-44"><SelectValue /></SelectTrigger>
          <SelectContent><SelectGroup>{[{ value: "all", label: t("communication.notifications.all") }, { value: "action", label: t("communication.notifications.action") }, { value: "update", label: t("communication.notifications.update") }].map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectGroup></SelectContent>
        </Select>
      </div>
      {notifications.isError ? <Card><CardContent className="type-body text-destructive" role="alert">{t("communication.notifications.failed")}</CardContent></Card> : null}
      <TableCard>
        <Table className="w-full table-fixed"><colgroup><col className="w-40" /><col className="w-1/2" /><col className="w-24" /><col className="w-40" /></colgroup>
          <TableHeader><TableRow><TableHead>{t("communication.notifications.date")}</TableHead><TableHead>{t("communication.notifications.title")}</TableHead><TableHead>{t("communication.notifications.status")}</TableHead><TableHead>{t("communication.notifications.category")}</TableHead></TableRow></TableHeader>
          <TableBody aria-busy={notifications.isLoading || undefined}>
            {notifications.isLoading ? <ContactRowsSkeleton rows={5} /> : null}
            {!notifications.isLoading && rows.map((item) => {
              const copy = notificationCopy(item, navT as never, intlLocale(i18n.language));
              const href = notificationHref(item, i18n.language);
              return <TableRow key={item.id}>
                <TableCell>{formatDateTime(item.occurredAt, i18n.language, { dateStyle: "medium", timeStyle: "short" })}</TableCell>
                <TableCell>
                  {href ? <Button className="text-left" nativeButton={false} onClick={() => markItemRead(item.id)} render={<Link href={href} />} variant="link">{copy.title} — {copy.line}</Button> : <div className="flex flex-col"><span className="type-item-title">{copy.title}</span><span className="type-body-muted">{copy.line}</span></div>}
                </TableCell>
                <TableCell>{item.read ? t("communication.notifications.read") : t("communication.notifications.unread")}</TableCell>
                <TableCell>{t(`communication.notifications.${item.category}`)}</TableCell>
              </TableRow>;
            })}
            {!notifications.isLoading && !rows.length ? <TableRow><TableCell className="h-24 text-center" colSpan={4}><EmptyState title={t("communication.notifications.empty")} /></TableCell></TableRow> : null}
          </TableBody>
        </Table>
      </TableCard>
      <div className="flex items-center justify-between gap-2"><span className="type-body-muted">{Math.min(pageIndex * pageSize + 1, filtered.length)}-{Math.min((pageIndex + 1) * pageSize, filtered.length)} / {filtered.length}</span><div className="flex gap-2"><Button disabled={pageIndex === 0} onClick={() => setPageIndex((value) => value - 1)} size="sm" variant="outline">‹</Button><Button disabled={(pageIndex + 1) * pageSize >= filtered.length} onClick={() => setPageIndex((value) => value + 1)} size="sm" variant="outline">›</Button></div></div>
    </div>
  );
}
