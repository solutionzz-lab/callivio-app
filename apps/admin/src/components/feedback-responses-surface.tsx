"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { useActiveBusiness } from "@/hooks/use-active-business";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/locale";
import { requestJson } from "@/lib/request-json";

type Row = {
  id: string;
  rating: number;
  comment: string | null;
  sentiment: string | null;
  reviewStatus: string;
  submittedAt: string;
  contactId: string | null;
  serviceId: string | null;
  appointmentId: string | null;
  callId: string | null;
};

export function FeedbackResponsesSurface() {
  const { t } = useTranslation("feedback");
  const { i18n } = useTranslation();
  const { business } = useActiveBusiness();
  const businessId = business?.businessId;
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const [notes, setNotes] = useState("");

  const list = useQuery({ queryKey: ["feedback", "responses", businessId], queryFn: () => requestJson<{ items: Row[] }>("/api/feedback/responses"), enabled: Boolean(business) });
  const review = useMutation({
    mutationFn: (input: Record<string, unknown>) => requestJson("/api/feedback/responses", { method: "PATCH", body: JSON.stringify(input) }),
    onSuccess: async () => { setNotes(""); await queryClient.invalidateQueries({ queryKey: ["feedback", businessId] }); },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <h1 className="type-item-title">{t("responsesTitle")}</h1>
      {list.isPending ? <div className="flex flex-col gap-2">{[1, 2, 3].map((i) => <Skeleton className="h-16 w-full" key={i} />)}</div>
        : (list.data?.items.length ?? 0) === 0 ? <EmptyState title={t("noFeedback")} />
        : <ul className="flex flex-col gap-2">{(list.data?.items ?? []).map((row) => (
          <li className="rounded-lg border p-3" key={row.id}>
            <button className="text-left" onClick={() => setSelected(row.id)}>
              <span className="type-item-title">{"★".repeat(row.rating)}</span>
              <span className="ml-2 type-caption text-muted-foreground">{formatDateTime(row.submittedAt, i18n.language)}</span>
              {row.comment ? <p className="mt-1 type-body-muted">{row.comment}</p> : null}
              <p className="mt-1 type-caption text-muted-foreground">{row.sentiment ?? t("unclassified")} · {row.reviewStatus}</p>
            </button>
            {selected === row.id ? (
              <div className="mt-3 flex flex-col gap-2">
                <Textarea onChange={(event) => setNotes(event.target.value)} placeholder={t("internalNotes")} value={notes} />
                <div className="flex flex-wrap gap-2">
                  <Button disabled={review.isPending} onClick={() => review.mutate({ responseId: row.id, reviewStatus: "reviewed", notes })} size="sm">{t("markReviewed")}</Button>
                  <Button disabled={review.isPending} onClick={() => review.mutate({ responseId: row.id, reviewStatus: "resolved" })} size="sm" variant="outline">{t("markResolved")}</Button>
                  <Button disabled={review.isPending} onClick={() => review.mutate({ responseId: row.id, sentiment: "negative", notes })} size="sm" variant="ghost">{t("correctNegative")}</Button>
                </div>
              </div>
            ) : null}
          </li>
        ))}</ul>}
    </div>
  );
}