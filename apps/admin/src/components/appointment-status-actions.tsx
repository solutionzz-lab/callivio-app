"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useActiveBusiness } from "@/hooks/use-active-business";
import { APPOINTMENT_ROLES } from "@/components/cancel-appointment-button";
import { requestJson } from "@/lib/request-json";

type Status = "confirmed" | "completed" | "no_show";

/** Manual lifecycle actions, shown only for states the server accepts. */
export function AppointmentStatusActions({ appointmentId, status }: { appointmentId: string; status: string }) {
  const { t } = useTranslation("agent");
  const { business } = useActiveBusiness();
  const queryClient = useQueryClient();
  const label = (key: string) => t(`sections.services.management.${key}`) as string;
  const canEdit = Boolean(business && APPOINTMENT_ROLES.includes(business.role));
  const mutation = useMutation({
    mutationFn: async (next: Status) => await requestJson(`/api/appointments/${appointmentId}/status?businessId=${encodeURIComponent(business!.businessId)}`, { method: "POST", body: JSON.stringify({ status: next }) }),
    onSuccess: async () => {
      toast.success(label("statusUpdated"));
      await queryClient.invalidateQueries({ queryKey: ["appointments", business!.businessId] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard", business!.businessId] });
    },
    onError: () => toast.error(label("statusFailed")),
  });
  if (!canEdit) return null;
  const actions: Array<{ status: Status; key: string }> = [];
  if (status === "pending" || status === "syncing") actions.push({ status: "confirmed", key: "confirm" });
  if (status === "confirmed") actions.push({ status: "completed", key: "completed" }, { status: "no_show", key: "noShow" });
  if (!actions.length) return null;
  return <div className="flex flex-wrap gap-2 px-4 pb-2">
    {actions.map((action) => <Button className="flex-1" disabled={mutation.isPending} key={action.status} onClick={() => mutation.mutate(action.status)} size="sm" title={label(`${action.key}Description`)} type="button" variant="outline">{label(action.key)}</Button>)}
  </div>;
}
