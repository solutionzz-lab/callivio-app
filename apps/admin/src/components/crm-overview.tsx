"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { Card, CardContent } from "@/components/ui/card";
import { HiddenTextSkeleton } from "@/components/loading-skeletons";
import { useActiveBusiness } from "@/hooks/use-active-business";
import { requestJson } from "@/lib/request-json";

type Overview = {
  days: number;
  totalContacts: number;
  newContacts: number;
  returningCustomers: number;
  leads: number;
  upcomingAppointmentContacts: number;
  recentlyContacted: number;
  unresolvedFollowUps: number;
};

/** Business-scoped counts from /api/crm/overview. Nothing is estimated. */
export function CrmOverview() {
  const { t } = useTranslation("contacts");
  const { business } = useActiveBusiness();
  const query = useQuery({
    queryKey: ["crm-overview", business?.businessId],
    queryFn: () => requestJson<Overview>(`/api/crm/overview?businessId=${encodeURIComponent(business!.businessId)}`),
    enabled: Boolean(business),
  });
  const items: Array<{ key: string; value: number }> = [
    { key: "totalContacts", value: query.data?.totalContacts ?? 0 },
    { key: "newContacts", value: query.data?.newContacts ?? 0 },
    { key: "returningCustomers", value: query.data?.returningCustomers ?? 0 },
    { key: "leads", value: query.data?.leads ?? 0 },
    { key: "upcoming", value: query.data?.upcomingAppointmentContacts ?? 0 },
    { key: "recentlyContacted", value: query.data?.recentlyContacted ?? 0 },
    { key: "followUps", value: query.data?.unresolvedFollowUps ?? 0 },
  ];
  return (
    <section aria-busy={query.isLoading || undefined} className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="type-section-title">{t("crm.overview.title")}</h2>
        {query.data ? <span className="type-body-muted">{t("crm.overview.period", { days: query.data.days })}</span> : null}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((item) => (
          <Card key={item.key}>
            <CardContent className="flex flex-col gap-1">
              {query.isLoading
                ? <HiddenTextSkeleton skeletonClassName="h-7 w-12">{String(item.value)}</HiddenTextSkeleton>
                : <span className="type-metric-sm">{item.value}</span>}
              <span className="type-body-muted">{t(`crm.overview.${item.key}`)}</span>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}
