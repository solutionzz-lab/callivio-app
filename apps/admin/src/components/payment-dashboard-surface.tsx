"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { useActiveBusiness } from "@/hooks/use-active-business";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/locale";
import { requestJson } from "@/lib/request-json";

type PaymentAnalytics = {
  grossVolumeMinor: number;
  refundVolumeMinor: number;
  netCollectedMinor: number;
  paymentCount: number;
  refundCount: number;
  failureCount: number;
  byStatus: Record<string, number>;
  byCurrency: Record<string, number>;
};

type PaymentItem = {
  id: string;
  paymentReference: string;
  appointmentId: string | null;
  contactId: string | null;
  contactName: string | null;
  contactPhone: string | null;
  provider: string;
  amountMinor: number;
  currency: string;
  status: string;
  paymentMode: string;
  refundedAmountMinor: number;
  createdAt: string;
  confirmedAt: string | null;
};

type PaymentListResponse = {
  items: PaymentItem[];
  nextCursor: string | null;
};

function formatMinorAmount(amountMinor: number, currency: string): string {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amountMinor / 100);
}

function StatCard({ label, value, loading }: { label: string; value: string | number; loading?: boolean }) {
  return (
    <div className="rounded-lg border bg-background p-4">
      <p className="type-caption text-muted-foreground">{label}</p>
      {loading ? <Skeleton className="mt-2 h-8 w-16" /> : <p className="type-item-title">{value}</p>}
    </div>
  );
}

export function PaymentDashboardSurface() {
  const { t } = useTranslation("customer-payments");
  const { i18n } = useTranslation();
  const { business } = useActiveBusiness();
  const businessId = business?.businessId;

  const analytics = useQuery({
    queryKey: ["customer-payments", "analytics", businessId],
    queryFn: () => requestJson<PaymentAnalytics>("/api/customer-payments/analytics"),
    enabled: Boolean(business),
  });

  const payments = useQuery({
    queryKey: ["customer-payments", "list", businessId],
    queryFn: () => requestJson<PaymentListResponse>("/api/customer-payments"),
    enabled: Boolean(business),
  });

  const a = analytics.data;
  const items = payments.data?.items ?? [];

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <h1 className="type-item-title">{t("dashboardTitle")}</h1>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <StatCard label={t("grossVolume")} value={a ? formatMinorAmount(a.grossVolumeMinor, "usd") : "—"} loading={analytics.isPending} />
        <StatCard label={t("netCollected")} value={a ? formatMinorAmount(a.netCollectedMinor, "usd") : "—"} loading={analytics.isPending} />
        <StatCard label={t("refundVolume")} value={a ? formatMinorAmount(a.refundVolumeMinor, "usd") : "—"} loading={analytics.isPending} />
        <StatCard label={t("paymentCount")} value={a?.paymentCount ?? 0} loading={analytics.isPending} />
        <StatCard label={t("failureCount")} value={a?.failureCount ?? 0} loading={analytics.isPending} />
        <StatCard label={t("refundCount")} value={a?.refundCount ?? 0} loading={analytics.isPending} />
      </div>

      {payments.isPending ? (
        <div className="flex flex-col gap-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-12 w-full animate-pulse rounded-lg bg-muted" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState title={t("noPayments")} />
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full">
            <thead className="border-b bg-muted/50">
              <tr>
                <th className="px-3 py-2 text-left type-caption">{t("reference")}</th>
                <th className="px-3 py-2 text-left type-caption">{t("customer")}</th>
                <th className="px-3 py-2 text-left type-caption">{t("amount")}</th>
                <th className="px-3 py-2 text-left type-caption">{t("status")}</th>
                <th className="px-3 py-2 text-left type-caption">{t("mode")}</th>
                <th className="px-3 py-2 text-left type-caption">{t("created")}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-b">
                  <td className="px-3 py-2 type-body">{item.paymentReference}</td>
                  <td className="px-3 py-2 type-body">
                    {item.contactName ?? item.contactPhone ?? item.contactId?.slice(0, 8) ?? "—"}
                  </td>
                  <td className="px-3 py-2 type-caption">{formatMinorAmount(item.amountMinor, item.currency)}</td>
                  <td className="px-3 py-2 type-caption">{item.status}</td>
                  <td className="px-3 py-2 type-caption">{item.paymentMode}</td>
                  <td className="px-3 py-2 type-caption text-muted-foreground">
                    {formatDateTime(item.createdAt, i18n.language)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
