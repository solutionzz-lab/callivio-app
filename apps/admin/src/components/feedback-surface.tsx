"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { useActiveBusiness } from "@/hooks/use-active-business";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import Link from "next/link";
import { formatDateTime } from "@/lib/locale";
import { requestJson } from "@/lib/request-json";

type Summary = {
  totalResponses: number;
  averageRating: number | null;
  positive: number;
  neutral: number;
  negative: number;
  responseRate: number | null;
  pendingRequests: number;
  openRecoveryCases: number;
  byChannel: Record<string, number>;
};

type ResponseItem = {
  id: string;
  rating: number;
  comment: string | null;
  sentiment: string | null;
  reviewStatus: string;
  submittedAt: string;
};

function Stat({ label, value, loading }: { label: string; value: string | number; loading?: boolean }) {
  return <div className="rounded-lg border bg-background p-4"><p className="type-caption text-muted-foreground">{label}</p>{loading ? <Skeleton className="mt-2 h-8 w-16" /> : <p className="type-item-title">{value}</p>}</div>;
}

export function FeedbackSurface() {
  const { t } = useTranslation("feedback");
  const { i18n } = useTranslation();
  const { business } = useActiveBusiness();
  const businessId = business?.businessId;
  const summary = useQuery({ queryKey: ["feedback", "summary", businessId], queryFn: () => requestJson<Summary>("/api/feedback/summary"), enabled: Boolean(business) });
  const responses = useQuery({ queryKey: ["feedback", "responses", businessId], queryFn: () => requestJson<{ items: ResponseItem[] }>("/api/feedback/responses"), enabled: Boolean(business) });
  const s = summary.data;

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="type-item-title">{t("title")}</h1>
        <Link className={buttonVariants({ size: "sm", variant: "outline" })} href="/feedback/responses">{t("openResponses")}</Link>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label={t("totalResponses")} value={s?.totalResponses ?? 0} loading={summary.isPending} />
        <Stat label={t("averageRating")} value={s?.averageRating ?? "—"} loading={summary.isPending} />
        <Stat label={t("positive")} value={s?.positive ?? 0} loading={summary.isPending} />
        <Stat label={t("negative")} value={s?.negative ?? 0} loading={summary.isPending} />
        <Stat label={t("responseRate")} value={s?.responseRate !== null && s?.responseRate !== undefined ? `${s.responseRate}%` : "—"} loading={summary.isPending} />
        <Stat label={t("pendingRequests")} value={s?.pendingRequests ?? 0} loading={summary.isPending} />
        <Stat label={t("openCases")} value={s?.openRecoveryCases ?? 0} loading={summary.isPending} />
      </div>
      <div>
        <h2 className="type-item-title">{t("recent")}</h2>
        {responses.isPending ? <div className="flex flex-col gap-2">{[1, 2, 3].map((i) => <Skeleton className="h-14 w-full" key={i} />)}</div>
          : (responses.data?.items.length ?? 0) === 0 ? <EmptyState title={t("noFeedback")} />
          : <ul className="mt-3 flex flex-col gap-2">{(responses.data?.items ?? []).map((item) => (
            <li className="rounded-lg border p-3" key={item.id}>
              <p className="type-body">{"★".repeat(item.rating)}<span className="ml-2 type-caption text-muted-foreground">{formatDateTime(item.submittedAt, i18n.language)}</span></p>
              {item.comment ? <p className="mt-1 type-body-muted">{item.comment}</p> : null}
              <p className="mt-1 type-caption text-muted-foreground">{item.sentiment ?? t("unclassified")} · {item.reviewStatus}</p>
            </li>
          ))}</ul>}
      </div>
    </div>
  );
}