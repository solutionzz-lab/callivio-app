"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requestJson } from "@/lib/request-json";

export default function ManageBookingPage() {
  const params = useParams<{ token: string }>();
  const [action, setAction] = useState<"cancel" | "reschedule">("cancel");
  const [startsAt, setStartsAt] = useState("");
  const [message, setMessage] = useState("");
  async function submit() {
    try {
      const result = await requestJson<{ status?: string; startsAt?: string }>("/api/public-bookings/manage", {
        method: "POST",
        body: JSON.stringify({ token: params.token, action, ...(action === "reschedule" ? { startsAt: new Date(startsAt).toISOString() } : {}) }),
      });
      setMessage(action === "cancel" ? "Appointment cancelled." : `Rescheduled to ${result.startsAt}`);
    } catch (err) { setMessage((err as Error).message); }
  }
  return (
    <main className="mx-auto max-w-lg p-4 md:p-6">
      <Card><CardHeader><CardTitle>Manage booking</CardTitle></CardHeader><CardContent className="flex flex-col gap-3">
        <div className="flex gap-2"><Button onClick={() => setAction("cancel")} size="sm" variant={action === "cancel" ? "secondary" : "outline"}>Cancel</Button><Button onClick={() => setAction("reschedule")} size="sm" variant={action === "reschedule" ? "secondary" : "outline"}>Reschedule</Button></div>
        {action === "reschedule" ? <Input onChange={(e) => setStartsAt(e.target.value)} type="datetime-local" value={startsAt} /> : null}
        <Button disabled={action === "reschedule" && !startsAt} onClick={submit}>Submit</Button>
        {message ? <p className="type-body-muted">{message}</p> : null}
      </CardContent></Card>
    </main>
  );
}
