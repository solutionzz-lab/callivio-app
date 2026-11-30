"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { BillingSectionNav } from "@/components/billing-section-nav";
import { SpendingCapSection } from "@/components/billing-spending-cap";
import { Card, CardContent } from "@/components/ui/card";
import { useActiveBusiness } from "@/hooks/use-active-business";
import { requestJson } from "@/lib/request-json";

type Billing = {
  effectivePlan: string;
  usageStatus: { overageSpendCents: number; overageSpendingCapCents: number | null; overageSpendingCapReached: boolean; usageComplete: boolean } | null;
  permissions: { hasBillingManagementAccess: boolean };
};

/** Only configured billing settings are exposed here; pricing and overage rates are not invented. */
export function BillingSettingsSurface() {
  const { i18n, t } = useTranslation("settings");
  const { business } = useActiveBusiness();
  const billing = useQuery({
    queryKey: ["billing", business?.businessId],
    queryFn: () => requestJson<Billing>(`/api/billing?businessId=${encodeURIComponent(business!.businessId)}`),
    enabled: Boolean(business),
  });
  const status = billing.data?.usageStatus;
  return (
    <div className="flex flex-1 flex-col gap-6">
      <BillingSectionNav />
      <div className="flex flex-col gap-1"><h1 className="type-page-title">{t("billingManagement.nav.settings")}</h1></div>
      {status && business ? <SpendingCapSection businessId={business.businessId} locale={i18n.language} status={{ plan: billing.data!.effectivePlan, overageSpendingCapCents: status.overageSpendingCapCents, overageSpendCents: status.overageSpendCents, overageSpendCentsComplete: status.usageComplete, overageSpendingCapReached: status.overageSpendingCapReached, hasBillingManagementAccess: billing.data!.permissions.hasBillingManagementAccess }} t={t as unknown as (key: string, options?: Record<string, unknown>) => string} /> : <Card><CardContent className="type-body-muted">{t("billingManagement.subscription.noAccount")}</CardContent></Card>}
    </div>
  );
}
