"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { useActiveBusiness } from "@/hooks/use-active-business";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { requestJson } from "@/lib/request-json";

type PaymentService = {
  serviceId: string;
  serviceName: string;
  paymentRequired: boolean;
  paymentMode: "deposit" | "full_payment" | "balance" | "optional";
  depositAmountMinor: number | null;
  depositPercent: number | null;
  depositRefundable: boolean;
};

type PaymentSettingsData = {
  services: PaymentService[];
};

function formatMinorAmount(amountMinor: number | null, currency: string): string {
  if (amountMinor === null) return "—";
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amountMinor / 100);
}

function CurrencyInput({
  label,
  value,
  onChange,
  currency,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  currency: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <Label>{label}</Label>
      <div className="flex items-center gap-2">
        <Input
          type="number"
          min={0}
          step={0.01}
          value={value !== null ? (value / 100).toFixed(2) : ""}
          onChange={(e) => {
            const parsed = parseFloat(e.target.value);
            onChange(isNaN(parsed) ? null : Math.round(parsed * 100));
          }}
          placeholder="0.00"
        />
        <span className="text-muted-foreground text-sm">{currency.toUpperCase()}</span>
      </div>
    </div>
  );
}

export function PaymentSettingsSurface() {
  const { t } = useTranslation("customer-payments");
  const { business } = useActiveBusiness();
  const businessId = business?.businessId;
  const queryClient = useQueryClient();

  const settings = useQuery({
    queryKey: ["customer-payments", "settings", businessId],
    queryFn: () =>
      requestJson<PaymentSettingsData>(
        `/api/customer-payments/settings?serviceId=${encodeURIComponent("")}`,
      ),
    enabled: Boolean(business),
  });

  const [services, setServices] = useState<PaymentService[]>([]);

  if (settings.data?.services) {
    setServices(settings.data.services);
  }

  const save = useMutation({
    mutationFn: async (input: {
      serviceId: string;
      paymentRequired?: boolean;
      paymentMode?: string;
      depositAmountMinor?: number | null;
      depositPercent?: number | null;
      depositRefundable?: boolean;
    }) => {
      return requestJson(`/api/customer-payments/settings`, {
        method: "PATCH",
        body: JSON.stringify(input),
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["customer-payments", "settings", businessId] });
      toast.success(t("settingsSaved"));
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <h1 className="type-item-title">{t("title")}</h1>
      <p className="type-body-muted">{t("description")}</p>

      {settings.isPending ? (
        <div className="flex flex-col gap-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 w-full animate-pulse rounded-lg bg-muted" />
          ))}
        </div>
      ) : (
        <div className="grid gap-6">
          {services.map((service) => (
            <Card key={service.serviceId} className="rounded-lg border p-5">
              <CardHeader>
                <CardTitle className="text-lg">{service.serviceName}</CardTitle>
                <p className="text-muted-foreground text-sm">{t("servicePaymentSettings")}</p>
              </CardHeader>
              <CardContent className="grid gap-4">
                <div className="flex items-center gap-3">
                  <Switch
                    checked={service.paymentRequired}
                    onCheckedChange={(checked) =>
                      setServices((prev) =>
                        prev.map((s) =>
                          s.serviceId === service.serviceId
                            ? { ...s, paymentRequired: checked }
                            : s,
                        ),
                      )
                    }
                  />
                  <Label>{t("requireOnlinePayment")}</Label>
                </div>
                <div className="flex flex-col gap-3">
                  <Label>{t("paymentMode")}</Label>
                  <Select
                    value={service.paymentMode}
                    onValueChange={(value) =>
                      setServices((prev) =>
                        prev.map((s) =>
                          s.serviceId === service.serviceId
                            ? { ...s, paymentMode: value as any }
                            : s,
                        ),
                      )
                    }
                  >
                    <SelectTrigger className="w-48">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="optional">{t("optional")}</SelectItem>
                      <SelectItem value="deposit">{t("deposit")}</SelectItem>
                      <SelectItem value="full_payment">{t("fullPayment")}</SelectItem>
                      <SelectItem value="balance">{t("balance")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {(service.paymentMode === "deposit" ||
                  service.paymentMode === "full_payment") && (
                  <>
                    <CurrencyInput
                      label={t("depositAmount")}
                      value={service.depositAmountMinor}
                      onChange={(value) =>
                        setServices((prev) =>
                          prev.map((s) =>
                            s.serviceId === service.serviceId
                              ? { ...s, depositAmountMinor: value }
                              : s,
                          ),
                        )
                      }
                      currency="usd"
                    />
                    <div className="flex items-end gap-2">
                      <Input
                        type="number"
                        min={1}
                        max={100}
                        value={service.depositPercent ?? ""}
                        onChange={(e) => {
                          const parsed = parseInt(e.target.value, 10);
                          setServices((prev) =>
                            prev.map((s) =>
                              s.serviceId === service.serviceId
                                ? { ...s, depositPercent: isNaN(parsed) ? null : parsed }
                                : s,
                            ),
                          );
                        }}
                        placeholder="1-100"
                        className="w-20"
                      />
                      <span className="text-muted-foreground text-sm">%</span>
                    </div>
                    <p className="text-muted-foreground text-sm">
                      {service.depositAmountMinor !== null
                        ? `${t("depositEquals")} ${formatMinorAmount(
                            service.depositAmountMinor,
                            "usd",
                          )}`
                        : service.depositPercent !== null
                        ? `${t("depositPercentOf")} ${service.depositPercent}%`
                        : ""}
                    </p>
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={service.depositRefundable}
                        onCheckedChange={(checked) =>
                          setServices((prev) =>
                            prev.map((s) =>
                              s.serviceId === service.serviceId
                                ? { ...s, depositRefundable: checked }
                                : s,
                            ),
                          )
                        }
                      />
                      <Label>{t("depositRefundable")}</Label>
                    </div>
                  </>
                )}
                <Button
                  disabled={save.isPending}
                  onClick={() => {
                    const current = services.find((s) => s.serviceId === service.serviceId);
                    if (!current) return;
                    save.mutate({
                      serviceId: service.serviceId,
                      paymentRequired: current.paymentRequired,
                      paymentMode: current.paymentMode,
                      depositAmountMinor: current.depositAmountMinor,
                      depositPercent: current.depositPercent,
                      depositRefundable: current.depositRefundable,
                    });
                  }}
                >
                  {t("save")}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
