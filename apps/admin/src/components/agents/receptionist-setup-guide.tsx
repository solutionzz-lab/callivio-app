"use client";

import Link from "next/link";
import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Surface } from "@/components/ui/surface";
import { useAgentSettingsQuery } from "@/hooks/use-agent-settings";

/**
 * A guided path through the real settings that already exist for an agent.
 * Each row links to a working page; no step claims completion without saved
 * backend state.
 */
export function ReceptionistSetupGuide({ businessId, agentId }: { businessId: string; agentId: string }) {
  const { t } = useTranslation("agent");
  const query = useAgentSettingsQuery(businessId, agentId);
  const profile = query.data?.profile;
  const steps = [
    { key: "basic", href: `/agents/${agentId}`, done: Boolean(profile?.name) },
    { key: "personality", href: `/agents/${agentId}`, done: Boolean(profile?.name) },
    { key: "voice", href: `/agents/${agentId}`, done: Boolean(profile?.voice) },
    { key: "greeting", href: `/agents/${agentId}`, done: Boolean(profile?.greeting?.trim()) },
    { key: "knowledge", href: `/agents/${agentId}/knowledge`, done: Boolean(query.data?.hasKnowledgeSources) },
    { key: "handling", href: `/agents/${agentId}`, done: Boolean(profile?.bookingMode) },
    { key: "test", href: `/agents/${agentId}`, done: false },
  ];
  return (
    <Surface aria-busy={query.isLoading || undefined} className="flex flex-col gap-3 p-5">
      <div className="flex flex-col gap-1">
        <h2 className="type-section-title">{t("setup.title")}</h2>
        <p className="type-body-muted">{t("setup.description")}</p>
      </div>
      <ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {query.isLoading ? Array.from({ length: 7 }).map((_, index) => <Skeleton className="h-10 w-full rounded-xl" key={index} />) : steps.map((step, index) => (
          <li key={step.key}>
            <Link className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2 type-body transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring" href={step.href}>
              <span className="flex min-w-0 items-center gap-2">
                <span className="type-caption text-muted-foreground">{index + 1}.</span>
                <span className="truncate">{t(`setup.${step.key}`)}</span>
              </span>
              <Badge variant={step.done ? "secondary" : "outline"}>{t(step.done ? "setup.done" : "setup.todo")}</Badge>
            </Link>
          </li>
        ))}
      </ol>
    </Surface>
  );
}
