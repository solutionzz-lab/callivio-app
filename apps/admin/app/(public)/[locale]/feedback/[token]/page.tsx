"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { requestJson } from "@/lib/request-json";

export default function PublicFeedbackPage() {
  const params = useParams<{ token: string }>();
  const token = params.token ?? "";
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "invalid">("idle");
  const [error, setError] = useState("");

  async function submit() {
    if (!rating) return;
    setState("sending");
    try {
      await requestJson("/api/feedback/public", {
        method: "POST",
        body: JSON.stringify({ token, rating, comment: comment.trim() || null }),
      });
      setState("done");
    } catch (err) {
      const failure = err as Error & { code?: string };
      setError(failure.code === "feedback_link_invalid" ? "This feedback link is no longer valid." : failure.message);
      setState(failure.code === "feedback_link_invalid" ? "invalid" : "idle");
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-lg items-center justify-center p-4">
      <Card className="w-full">
        <CardHeader><CardTitle>Share your feedback</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          {state === "done" ? <p>Thank you. Your feedback was submitted.</p> : state === "invalid" ? <p>{error}</p> : (
            <>
              <p className="type-body-muted">How was your experience?</p>
              <div className="flex gap-1" role="group" aria-label="Rating">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button aria-label={`${value} stars`} className={rating === value ? "text-primary" : "text-muted-foreground"} key={value} onClick={() => setRating(value)} type="button">
                    <span aria-hidden="true" className="text-2xl">★</span>
                  </button>
                ))}
              </div>
              <Textarea maxLength={2000} onChange={(event) => setComment(event.target.value)} placeholder="Optional comment" value={comment} />
              {error ? <p className="type-caption text-destructive">{error}</p> : null}
              <Button disabled={!rating || state === "sending"} onClick={submit}>Submit feedback</Button>
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}