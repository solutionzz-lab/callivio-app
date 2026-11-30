"use client";

import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/badge";
import { FieldError } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Surface } from "@/components/ui/surface";
import { requestJson } from "@/lib/request-json";

type Result = {
  outcome: "found" | "empty";
  mode: "hybrid" | "keyword";
  durationMs: number;
  matches: Array<{ chunkId: string; title: string; excerpt: string; sourceUrl: string | null; sequence: number | null }>;
};

/** Retrieval-only preview of what the receptionist would use. No answer is generated. */
export function KnowledgeTestPanel({ businessId, agentId }: { businessId: string; agentId?: string }) {
  const { t } = useTranslation("agent");
  const label = (key: string) => t(`sections.knowledge.overview.${key}`) as string;
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const query = question.trim();
    if (!query || loading) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      setResult(await requestJson<Result>("/api/knowledge/test", {
        method: "POST",
        body: JSON.stringify({ businessId, query, ...(agentId ? { agentId } : {}) }),
      }));
    } catch {
      setError(t("sections.knowledge.overview.testEmpty"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Surface className="flex flex-col gap-3 p-5">
      <div className="flex flex-col gap-1">
        <h2 className="type-section-title">{label("testTitle")}</h2>
        <p className="type-body-muted">{label("testDescription")}</p>
      </div>
      <form onSubmit={submit}>
        <InputGroup>
          <InputGroupInput aria-label={label("search")} maxLength={2000} onChange={(event) => setQuestion(event.target.value)} placeholder={label("testPlaceholder")} value={question} />
          <InputGroupAddon align="inline-end">
            <InputGroupButton disabled={!question.trim() || loading} type="submit">{label("testSubmit")}</InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      </form>
      {error ? <FieldError>{error}</FieldError> : null}
      {loading ? <div className="flex flex-col gap-2"><Skeleton className="h-5 w-32" /><Skeleton className="h-16 w-full rounded-xl" /></div> : null}
      {result ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2 type-caption text-muted-foreground">
            <Badge variant={result.outcome === "found" ? "secondary" : "outline"}>{result.outcome === "found" ? label("testFound") : label("testEmpty")}</Badge>
            <span>{label("testLatency")}: {result.durationMs} ms</span>
            <span>{result.mode}</span>
          </div>
          {result.matches.map((match) => (
            <div className="flex flex-col gap-1 rounded-xl border border-border p-3" key={match.chunkId}>
              <span className="type-item-title">{match.title}</span>
              <p className="type-body-muted whitespace-pre-wrap">{match.excerpt}</p>
              {match.sourceUrl ? <span className="type-caption text-muted-foreground">{match.sourceUrl}</span> : null}
            </div>
          ))}
        </div>
      ) : null}
    </Surface>
  );
}
