"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { BillingSectionNav } from "@/components/billing-section-nav";
import { CancelPlanDialog } from "@/components/cancel-plan-dialog";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { useActiveBusiness } from "@/hooks/use-active-business";
import { formatDateTime, intlLocale } from "@/lib/locale";
import { requestJson } from "@/lib/request-json";

type Billing = {
  account: { plan: string | null; billingInterval: string | null; subscriptionState: string | null; currentPeriodEnd: string | null; currency?: string | null } | null;
  effectivePlan: string;
  entitlement: { live?: boolean } | null;
  planEndsAt: string | null;
  permissions: { hasBillingManagementAccess: boolean; hasCustomerPortalAccess: boolean; hasCheckoutAccess: boolean };
};

/** Direct-business subscription state, sourced only from the confirmed billing account. */
export function BillingSubscriptionSurface() {
  const { i18n, t } = useTranslation("settings");
  const { business } = useActiveBusiness();
  const billing = useQuery({
    queryKey: ["billing", business?.businessId],
    queryFn: () => requestJson<Billing>(`/api/billing?businessId=${encodeURIComponent(business!.businessId)}`),
    enabled: Boolean(business),
  });
  const account = billing.data?.account;
  const facts = [
    [t("billingManagement.subscription.plan"), account?.plan ?? billing.data?.effectivePlan ?? "—"],
    [t("billingManagement.subscription.status"), account?.subscriptionState ?? "—"],
    [t("billingManagement.subscription.interval"), account?.billingInterval ?? "—"],
    [t("billingManagement.subscription.renewal"), account?.currentPeriodEnd ? formatDateTime(account.currentPeriodEnd, i18n.language, { dateStyle: "medium" }) : "—"],
    [t("billingManagement.subscription.entitlement"), billing.data?.entitlement ? String(billing.data.entitlement.live) : "—"],
  ] as const;

  return (
    <div className="flex flex-1 flex-col gap-6">
      <BillingSectionNav />
      <div className="flex flex-col gap-1"><h1 className="type-page-title">{t("billingManagement.subscription.title")}</h1><p className="type-body-muted">{t("billingManagement.subscription.description")}</p></div>
      <Card><CardContent className="flex flex-col gap-3">
        {facts.map(([label, value]) => <div className="flex flex-wrap justify-between gap-2" key={label}><span className="type-meta">{label}</span><span className="type-body">{value}</span></div>)}
        {billing.data && !account ? <p className="type-body-muted">{t("billingManagement.subscription.noAccount")}</p> : null}
        <p className="type-body-muted">{t("billingManagement.subscription.note")}</p>
        <div className="flex flex-wrap gap-2">
          {billing.data?.permissions.hasCheckoutAccess ? <Button nativeButton={false} render={<Link href="/workspace/billing" />} variant="outline">{t("billingManagement.subscription.upgrade")}</Button> : null}
          {billing.data?.permissions.hasBillingManagementAccess && billing.data.planEndsAt ? <CancelPlanDialog businessId={business!.businessId} onCanceled={() => void billing.refetch()} periodEnd={account?.currentPeriodEnd ?? null} plan={account?.plan ?? billing.data?.effectivePlan ?? "starter"} /> : null}
        </div>
        <span className="type-meta">{intlLocale(i18n.language)}</span>
      </CardContent></Card>
    </div>
  );
}
