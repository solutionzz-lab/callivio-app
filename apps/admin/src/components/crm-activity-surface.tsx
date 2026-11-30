"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useTranslation } from "react-i18next";

import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";
import { ContactRowsSkeleton } from "@/components/loading-skeletons";
import { Table, TableBody, TableCard } from "@/components/ui/table";
import { useActiveBusiness } from "@/hooks/use-active-business";
import { formatDateTime } from "@/lib/locale";
import { requestJson } from "@/lib/request-json";

type ActivityEvent = {
  id: string;
  type: "call" | "message" | "appointment" | "note" | "lead";
  at: string;
  title: string;
  detail: string | null;
  href: string | null;
  contactId: string | null;
  contactName: string | null;
};

/** Business-wide real activity. No event is synthesized. */
export function CrmActivitySurface() {
  const { t, i18n } = useTranslation("contacts");
  const { business } = useActiveBusiness();
  const query = useQuery({
    queryKey: ["crm-activity", business?.businessId],
    queryFn: () => requestJson<{ events: ActivityEvent[] }>(`/api/crm/activity?businessId=${encodeURIComponent(business!.businessId)}`),
    enabled: Boolean(business),
  });
  const events = query.data?.events ?? [];
  if (query.isLoading) return <TableCard aria-busy><Table><TableBody><ContactRowsSkeleton rows={6} /></TableBody></Table></TableCard>;
  if (!events.length) return <EmptyState title={t("crm.timeline.empty")} />;
  return (
    <section aria-busy={query.isLoading || undefined} className="flex flex-col gap-2">
      <h2 className="type-section-title">{t("crm.tabs.activity")}</h2>
      <div className="divide-y rounded-lg border bg-card">
        {events.map((event) => (
          <div className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between" key={event.id}>
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">{t(`crm.timeline.${event.type}`)}</Badge>
                <span className="type-item-title truncate">{event.title}</span>
              </div>
              {event.detail ? <span className="type-body-muted truncate">{event.detail}</span> : null}
              {event.contactId ? <Link className="truncate text-primary hover:underline" href={`/contacts/${event.contactId}`}>{event.contactName ?? t("table.contact")}</Link> : null}
            </div>
            <span className="whitespace-nowrap type-body-muted">{formatDateTime(event.at, i18n.language, { dateStyle: "medium", timeStyle: "short" })}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
