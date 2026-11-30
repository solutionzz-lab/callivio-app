"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { useActiveBusiness } from "@/hooks/use-active-business";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { requestJson } from "@/lib/request-json";
import { formatDateTime } from "@/lib/locale";

type DashboardData = {
  totalCalls: number;
  completedCalls: number;
  missedCalls: number;
  transferredCalls: number;
  bookedAppointments: number;
  averageDurationSeconds: number | null;
  evaluationsCompleted: number;
  evaluationsPending: number;
  knowledgeGapsPending: number;
  recommendationsOpen: number;
  from: string;
  to: string;
};

type CallItem = {
  id: string;
  startedAt: string;
  endedAt: string | null;
  status: string;
  disposition: string | null;
  transferState: string | null;
  durationSeconds: number | null;
  contactName: string | null;
  contactPhone: string | null;
  evaluationStatus: string | null;
  evaluationScore: number | null;
};

type CallsResponse = {
  items: CallItem[];
  hasNextPage: boolean;
};

type EvaluationDimension = {
  id: string;
  dimension: string;
  score: number | null;
  evidence: string | null;
  evidenceAvailable: boolean;
  source: string;
};

type EvaluationData = {
  evaluation: {
    id: string;
    status: string;
    source: string;
    overallScore: number | null;
    evidenceAvailable: boolean;
    processingError: string | null;
    startedAt: string;
    completedAt: string | null;
    reviewedByUserId: string | null;
    reviewedAt: string | null;
  } | null;
  dimensions: EvaluationDimension[];
};

type KnowledgeGap = {
  id: string;
  callId: string | null;
  topic: string;
  question: string;
  evidence: string | null;
  occurrenceCount: number;
  reviewStatus: string;
  suggestedImprovement: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
};

type Recommendation = {
  id: string;
  callId: string | null;
  category: string;
  title: string;
  description: string;
  evidence: string;
  source: string;
  status: string;
  createdAt: string;
};

function StatCard({ label, value, loading }: { label: string; value: string | number; loading?: boolean }) {
  return (
    <div className="rounded-lg border bg-background p-4">
      <p className="type-caption text-muted-foreground">{label}</p>
      {loading ? <Skeleton className="mt-2 h-8 w-16" /> : <p className="type-item-title">{value}</p>}
    </div>
  );
}

function CallRow({ call, onSelect }: { call: CallItem; onSelect: (id: string) => void }) {
  const { i18n } = useTranslation();
  return (
    <tr className="border-b">
      <td className="px-3 py-2 type-body">
        <button className="text-left text-primary underline underline-offset-2" onClick={() => onSelect(call.id)}>
          {call.contactName ?? call.id.slice(0, 8)}
        </button>
      </td>
      <td className="px-3 py-2 type-caption text-muted-foreground">
        {formatDateTime(call.startedAt, i18n.language)}
      </td>
      <td className="px-3 py-2 type-caption">{call.status}</td>
      <td className="px-3 py-2 type-caption">{call.durationSeconds ? `${call.durationSeconds}s` : "—"}</td>
      <td className="px-3 py-2 type-caption">{call.evaluationStatus ?? "none"}</td>
      <td className="px-3 py-2 type-caption">{call.evaluationScore ?? "—"}</td>
    </tr>
  );
}

export function VoiceIntelligenceSurface() {
  const { t } = useTranslation("voice-intelligence");
  const { i18n } = useTranslation();
  const { business } = useActiveBusiness();
  const businessId = business?.businessId;
  const queryClient = useQueryClient();
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState("");

  const dashboard = useQuery({
    queryKey: ["voice-intelligence", "dashboard", businessId],
    queryFn: () => requestJson<DashboardData>("/api/voice-intelligence/dashboard"),
    enabled: Boolean(business),
  });

  const calls = useQuery({
    queryKey: ["voice-intelligence", "calls", businessId],
    queryFn: () => requestJson<CallsResponse>("/api/voice-intelligence/calls"),
    enabled: Boolean(business),
  });

  const evaluation = useQuery({
    queryKey: ["voice-intelligence", "evaluation", businessId, selectedCallId],
    queryFn: () => requestJson<EvaluationData>(`/api/voice-intelligence/evaluations/${selectedCallId}`),
    enabled: Boolean(business && selectedCallId),
  });

  const knowledgeGaps = useQuery({
    queryKey: ["voice-intelligence", "knowledge-gaps", businessId],
    queryFn: () => requestJson<{ items: KnowledgeGap[] }>("/api/voice-intelligence/knowledge-gaps"),
    enabled: Boolean(business),
  });

  const recommendations = useQuery({
    queryKey: ["voice-intelligence", "recommendations", businessId],
    queryFn: () => requestJson<{ items: Recommendation[] }>("/api/voice-intelligence/recommendations"),
    enabled: Boolean(business),
  });

  const reviewMutation = useMutation({
    mutationFn: (input: { callId: string; notes: string | null; reviewStatus?: string }) =>
      requestJson(`/api/voice-intelligence/evaluations/${input.callId}`, {
        method: "POST",
        body: JSON.stringify({ notes: input.notes, reviewStatus: input.reviewStatus ?? "reviewed" }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["voice-intelligence", "evaluation", businessId, selectedCallId] });
      toast.success(t("reviewSaved"));
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const dismissMutation = useMutation({
    mutationFn: (input: { id: string; status: "dismissed" | "addressed" }) =>
      requestJson("/api/voice-intelligence/recommendations", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["voice-intelligence", "recommendations", businessId] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const d = dashboard.data;
  const callItems = calls.data?.items ?? [];
  const gapItems = knowledgeGaps.data?.items ?? [];
  const recItems = recommendations.data?.items ?? [];

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <h1 className="type-item-title">{t("title")}</h1>

      {/* Overview stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <StatCard label={t("totalCalls")} value={d?.totalCalls ?? 0} loading={dashboard.isPending} />
        <StatCard label={t("completedCalls")} value={d?.completedCalls ?? 0} loading={dashboard.isPending} />
        <StatCard label={t("missedCalls")} value={d?.missedCalls ?? 0} loading={dashboard.isPending} />
        <StatCard label={t("transferredCalls")} value={d?.transferredCalls ?? 0} loading={dashboard.isPending} />
        <StatCard label={t("avgDuration")} value={d?.averageDurationSeconds ? `${d.averageDurationSeconds}s` : "—"} loading={dashboard.isPending} />
        <StatCard label={t("evaluationsCompleted")} value={d?.evaluationsCompleted ?? 0} loading={dashboard.isPending} />
        <StatCard label={t("knowledgeGapsPending")} value={d?.knowledgeGapsPending ?? 0} loading={dashboard.isPending} />
        <StatCard label={t("recommendationsOpen")} value={d?.recommendationsOpen ?? 0} loading={dashboard.isPending} />
      </div>

      <Tabs defaultValue="calls">
        <TabsList>
          <TabsTrigger value="calls">{t("tabs.calls")}</TabsTrigger>
          <TabsTrigger value="evaluation">{t("tabs.evaluation")}</TabsTrigger>
          <TabsTrigger value="knowledgeGaps">{t("tabs.knowledgeGaps")}</TabsTrigger>
          <TabsTrigger value="recommendations">{t("tabs.recommendations")}</TabsTrigger>
        </TabsList>

        <TabsContent value="calls">
          {calls.isPending ? (
            <div className="flex flex-col gap-2">{[1,2,3,4,5].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : callItems.length === 0 ? (
            <EmptyState title={t("noCalls")} />
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full">
                <thead className="border-b bg-muted/50">
                  <tr>
                    <th className="px-3 py-2 text-left type-caption">{t("call")}</th>
                    <th className="px-3 py-2 text-left type-caption">{t("time")}</th>
                    <th className="px-3 py-2 text-left type-caption">{t("status")}</th>
                    <th className="px-3 py-2 text-left type-caption">{t("duration")}</th>
                    <th className="px-3 py-2 text-left type-caption">{t("evaluation")}</th>
                    <th className="px-3 py-2 text-left type-caption">{t("score")}</th>
                  </tr>
                </thead>
                <tbody>
                  {callItems.map((call) => (
                    <CallRow key={call.id} call={call} onSelect={setSelectedCallId} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </TabsContent>

        <TabsContent value="evaluation">
          {selectedCallId ? (
            <div className="flex flex-col gap-4">
              <h2 className="type-item-title">{t("evaluationFor")} {selectedCallId.slice(0, 8)}</h2>
              {evaluation.isPending ? (
                <div className="flex flex-col gap-2">{[1,2,3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
              ) : evaluation.data?.evaluation ? (
                <>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <StatCard label={t("overallScore")} value={evaluation.data.evaluation.overallScore ?? "—"} />
                    <StatCard label={t("status")} value={evaluation.data.evaluation.status} />
                    <StatCard label={t("source")} value={evaluation.data.evaluation.source} />
                    <StatCard label={t("evidenceAvailable")} value={evaluation.data.evaluation.evidenceAvailable ? t("yes") : t("no")} />
                    <StatCard label={t("completedAt")} value={evaluation.data.evaluation.completedAt ? formatDateTime(evaluation.data.evaluation.completedAt, i18n.language) : "—"} />
                    <StatCard label={t("reviewed")} value={evaluation.data.evaluation.reviewedByUserId ? t("yes") : t("no")} />
                  </div>
                  <div className="rounded-lg border">
                    <table className="w-full">
                      <thead className="border-b bg-muted/50">
                        <tr>
                          <th className="px-3 py-2 text-left type-caption">{t("dimension")}</th>
                          <th className="px-3 py-2 text-left type-caption">{t("score")}</th>
                          <th className="px-3 py-2 text-left type-caption">{t("evidence")}</th>
                          <th className="px-3 py-2 text-left type-caption">{t("source")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {evaluation.data.dimensions.map((dim) => (
                          <tr key={dim.id} className="border-b">
                            <td className="px-3 py-2 type-body">{dim.dimension}</td>
                            <td className="px-3 py-2 type-caption">{dim.score ?? "—"}</td>
                            <td className="px-3 py-2 type-caption text-muted-foreground">{dim.evidence ?? "—"}</td>
                            <td className="px-3 py-2 type-caption">{dim.source}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex flex-col gap-3">
                    <Textarea
                      placeholder={t("reviewNotesPlaceholder")}
                      value={reviewNotes}
                      onChange={(e) => setReviewNotes(e.target.value)}
                    />
                    <div className="flex gap-2">
                      <Button
                        onClick={() => reviewMutation.mutate({ callId: selectedCallId, notes: reviewNotes, reviewStatus: "reviewed" })}
                        disabled={reviewMutation.isPending}
                      >
                        {t("markReviewed")}
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => reviewMutation.mutate({ callId: selectedCallId, notes: reviewNotes, reviewStatus: "needs_improvement" })}
                        disabled={reviewMutation.isPending}
                      >
                        {t("needsImprovement")}
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => reviewMutation.mutate({ callId: selectedCallId, notes: reviewNotes, reviewStatus: "escalated" })}
                        disabled={reviewMutation.isPending}
                      >
                        {t("escalate")}
                      </Button>
                    </div>
                  </div>
                </>
              ) : (
                <EmptyState title={t("noEvaluation")} description={t("noEvaluationDescription")} />
              )}
            </div>
          ) : (
            <EmptyState title={t("selectCall")} description={t("selectCallDescription")} />
          )}
        </TabsContent>

        <TabsContent value="knowledgeGaps">
          {knowledgeGaps.isPending ? (
            <div className="flex flex-col gap-2">{[1,2,3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : gapItems.length === 0 ? (
            <EmptyState title={t("noKnowledgeGaps")} />
          ) : (
            <div className="flex flex-col gap-3">
              {gapItems.map((gap) => (
                <div key={gap.id} className="rounded-lg border p-4">
                  <div className="flex items-center justify-between">
                    <p className="type-item-title">{gap.topic}</p>
                    <span className="rounded-md bg-muted px-2 py-1 type-caption">{gap.reviewStatus}</span>
                  </div>
                  <p className="mt-1 type-body-muted">{gap.question}</p>
                  {gap.evidence && <p className="mt-1 type-caption text-muted-foreground">{t("evidence")}: {gap.evidence}</p>}
                  {gap.suggestedImprovement && <p className="mt-1 type-caption text-primary">{t("suggestedImprovement")}: {gap.suggestedImprovement}</p>}
                  <p className="mt-1 type-caption text-muted-foreground">{t("occurrences")}: {gap.occurrenceCount}</p>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="recommendations">
          {recommendations.isPending ? (
            <div className="flex flex-col gap-2">{[1,2,3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : recItems.length === 0 ? (
            <EmptyState title={t("noRecommendations")} />
          ) : (
            <div className="flex flex-col gap-3">
              {recItems.map((rec) => (
                <div key={rec.id} className="rounded-lg border p-4">
                  <div className="flex items-center justify-between">
                    <p className="type-item-title">{rec.title}</p>
                    <span className="rounded-md bg-muted px-2 py-1 type-caption">{rec.status}</span>
                  </div>
                  <p className="mt-1 type-body-muted">{rec.description}</p>
                  <p className="mt-1 type-caption text-muted-foreground">{t("evidence")}: {rec.evidence}</p>
                  {rec.status === "open" && (
                    <div className="mt-2 flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => dismissMutation.mutate({ id: rec.id, status: "addressed" })}>
                        {t("markAddressed")}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => dismissMutation.mutate({ id: rec.id, status: "dismissed" })}>
                        {t("dismiss")}
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
