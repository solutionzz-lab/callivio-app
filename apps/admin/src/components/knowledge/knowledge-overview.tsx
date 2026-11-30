"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Surface } from "@/components/ui/surface";
import { useKnowledgeSources } from "@/hooks/use-knowledge-sources";
import { requestJson } from "@/lib/request-json";
import { intlLocale } from "@/lib/locale";

type EmbeddingStatus = { total: number; matching: number; completed: number; pending: number; failed: number; missing: number };

/** Real counts from the business's existing knowledge and embedding-status APIs. */
export function KnowledgeOverview({ businessId }: { businessId: string }) {
  const { t, i18n } = useTranslation("agent");
  const label = (key: string) => t(`sections.knowledge.overview.${key}`) as string;
  const { sources: sourcesQuery } = useKnowledgeSources(businessId);
  const embedding = useQuery<EmbeddingStatus>({
    queryKey: ["knowledge-embedding-status", businessId],
    enabled: Boolean(businessId),
    queryFn: () => requestJson<EmbeddingStatus>("/api/knowledge/embedding-status"),
  });
  const rows = [...(sourcesQuery.data?.shared ?? [])];
  const ids = new Set(rows.map((row) => row.id));
  for (const row of sourcesQuery.data?.own ?? []) if (!ids.has(row.id)) rows.push(row);
  const count = (value: string) => rows.filter((row) => row.status === value).length;
  const lastSync = rows.filter((row) => row.status === "indexed").map((row) => new Date(row.updatedAt).getTime()).sort((a, b) => b - a)[0];
  const loading = sourcesQuery.isLoading || embedding.isLoading;
  const metrics = [
    { key: "totalSources", value: rows.length },
    { key: "indexed", value: count("indexed") },
    { key: "processing", value: count("pending") + count("processing") },
    { key: "failed", value: count("error") + count("failed") },
  ];
  return (
    <Surface aria-busy={loading || undefined} className="flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="type-section-title">{label("overviewTitle")}</h2>
        {embedding.data ? <Badge variant={embedding.data.matching === embedding.data.total ? "secondary" : "outline"}>{label("embeddingHealth")}: {embedding.data.matching}/{embedding.data.total}</Badge> : null}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {loading ? metrics.map((metric) => <Skeleton className="h-16 w-full rounded-xl" key={metric.key} />) : metrics.map((metric) => (
          <div className="flex flex-col gap-1 rounded-xl border border-border p-3" key={metric.key}>
            <span className="type-label text-muted-foreground">{label(metric.key)}</span>
            <span className="type-metric-sm">{metric.value}</span>
          </div>
        ))}
      </div>
      <p className="type-body-muted">
        {label("lastSync")}: {lastSync ? new Intl.DateTimeFormat(intlLocale(i18n.language), { dateStyle: "medium", timeStyle: "short" }).format(new Date(lastSync)) : label("noSync")}
      </p>
      <div className="flex flex-wrap gap-2">
        <Link className="type-body font-medium text-primary underline-offset-4 hover:underline" href="/workspace">{label("businessInfoAction")}</Link>
      </div>
    </Surface>
  );
}
