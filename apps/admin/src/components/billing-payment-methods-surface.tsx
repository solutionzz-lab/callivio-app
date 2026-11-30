"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { BillingSectionNav } from "@/components/billing-section-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useActiveBusiness } from "@/hooks/use-active-business";
import { requestJson } from "@/lib/request-json";

/** Provider-hosted payment management. No card data or tokens enter CALLIVIO. */
export function BillingPaymentMethodsSurface() {
  const { t } = useTranslation("settings");
  const { business } = useActiveBusiness();
  const [opening, setOpening] = useState(false);
  const account = useQuery({
    queryKey: ["billing", business?.businessId],
    queryFn: () => requestJson<{ permissions: { hasCustomerPortalAccess: boolean } }>(`/api/billing?businessId=${encodeURIComponent(business!.businessId)}`),
    enabled: Boolean(business),
  });
  const canManage = Boolean(account.data?.permissions.hasCustomerPortalAccess);

  const openPortal = async () => {
    setOpening(true);
    try {
      const result = await requestJson<{ url?: string }>("/api/billing/portal", { method: "POST", body: JSON.stringify({}) });
      if (result.url) window.location.assign(result.url);
      else toast.error(t("billingManagement.payment.noPortal"));
    } catch {
      toast.error(t("billingManagement.payment.noPortal"));
    } finally {
      setOpening(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-6">
      <BillingSectionNav />
      <div className="flex flex-col gap-1"><h1 className="type-page-title">{t("billingManagement.payment.title")}</h1><p className="type-body-muted">{t("billingManagement.payment.description")}</p></div>
      <Card><CardContent className="flex flex-col gap-3">
        <p className="type-body">{t("billingManagement.payment.portalNote")}</p>
        <p className="type-body-muted">{t("billingManagement.payment.safe")}</p>
        <Button className="self-start" disabled={!canManage || opening} onClick={() => void openPortal()}>{t("billingManagement.payment.portal")}</Button>
        {!canManage && !account.isLoading ? <p className="type-body-muted">{t("billingManagement.payment.noPortal")}</p> : null}
      </CardContent></Card>
    </div>
  );
}
