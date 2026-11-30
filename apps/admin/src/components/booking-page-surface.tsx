"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useActiveBusiness } from "@/hooks/use-active-business";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { requestJson } from "@/lib/request-json";

type Page = { id: string; enabled: boolean; publicName: string | null; publicDescription: string | null; phone: string | null; email: string | null; address: string | null; websiteUrl: string | null; welcomeHeading: string | null; introText: string | null; primaryColor: string | null; accentColor: string | null; showLogo: boolean; advanceDays: number; minimumNoticeMinutes: number; cancellationHours: number; reschedulingHours: number; requireEmail: boolean; requirePhone: boolean; requireNotes: boolean };

export function BookingPageSurface() {
  const { business } = useActiveBusiness();
  const businessId = business?.businessId;
  const queryClient = useQueryClient();
  const [form, setForm] = useState<Page | null>(null);
  const current = useQuery({ queryKey: ["booking-page", businessId], queryFn: () => requestJson<{ page: Page }>("/api/booking-page"), enabled: Boolean(business) });
  const analytics = useQuery({ queryKey: ["booking-page", "analytics", businessId], queryFn: () => requestJson<{ completed: number; failed: number; cancellations: number; rescheduled: number }>("/api/booking-page/analytics"), enabled: Boolean(business) });
  useEffect(() => { if (current.data?.page) setForm(current.data.page); }, [current.data]);
  const save = useMutation({ mutationFn: (value: Partial<Page>) => requestJson("/api/booking-page", { method: "PATCH", body: JSON.stringify(value) }), onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["booking-page", businessId] }); toast.success("Booking page saved"); }, onError: (error: Error) => toast.error(error.message) });
  if (!form) return <div className="p-6"><Skeleton className="h-40 w-full" /></div>;
  const set = <K extends keyof Page>(key: K, value: Page[K]) => setForm({ ...form, [key]: value });
  return (
    <div className="flex max-w-2xl flex-col gap-6 p-4 md:p-6">
      <h1 className="type-item-title">Booking page</h1>
      <div className="flex flex-col gap-3 rounded-lg border p-4">
        <label className="flex items-center gap-2 type-body"><input checked={form.enabled} onChange={(e) => set("enabled", e.target.checked)} type="checkbox" />Public booking enabled</label>
        <Input onChange={(e) => set("publicName", e.target.value)} placeholder="Public business name" value={form.publicName ?? ""} />
        <Input onChange={(e) => set("welcomeHeading", e.target.value)} placeholder="Welcome heading" value={form.welcomeHeading ?? ""} />
        <Input onChange={(e) => set("phone", e.target.value)} placeholder="Public phone" value={form.phone ?? ""} />
        <Input onChange={(e) => set("email", e.target.value)} placeholder="Public email" value={form.email ?? ""} />
        <Input onChange={(e) => set("address", e.target.value)} placeholder="Address" value={form.address ?? ""} />
        <Input onChange={(e) => set("advanceDays", Number(e.target.value))} type="number" value={form.advanceDays} />
        <Input onChange={(e) => set("minimumNoticeMinutes", Number(e.target.value))} type="number" value={form.minimumNoticeMinutes} />
        <Input onChange={(e) => set("cancellationHours", Number(e.target.value))} type="number" value={form.cancellationHours} />
        <Button disabled={save.isPending} onClick={() => save.mutate(form)}>Save</Button>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border p-3"><p className="type-caption text-muted-foreground">Completed</p><p className="type-item-title">{analytics.data?.completed ?? 0}</p></div>
        <div className="rounded-lg border p-3"><p className="type-caption text-muted-foreground">Failed</p><p className="type-item-title">{analytics.data?.failed ?? 0}</p></div>
        <div className="rounded-lg border p-3"><p className="type-caption text-muted-foreground">Cancelled</p><p className="type-item-title">{analytics.data?.cancellations ?? 0}</p></div>
        <div className="rounded-lg border p-3"><p className="type-caption text-muted-foreground">Rescheduled</p><p className="type-item-title">{analytics.data?.rescheduled ?? 0}</p></div>
      </div>
    </div>
  );
}
