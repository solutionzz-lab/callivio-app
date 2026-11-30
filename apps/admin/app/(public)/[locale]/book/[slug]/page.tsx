"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requestJson } from "@/lib/request-json";

type Service = { id: string; name: string; description: string | null; durationMinutes: number; priceMinor: number | null; priceType: string; currency: string };
type PublicPage = { business: { name: string; description: string | null; timezone: string }; appearance: { welcomeHeading: string | null; introText: string | null }; services: Service[]; staff: Array<{ id: string; name: string; services: string[] }> };

export default function PublicBookingPage() {
  const params = useParams<{ locale: string; slug: string }>();
  const [page, setPage] = useState<PublicPage | null>(null);
  const [error, setError] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [openings, setOpenings] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    requestJson<PublicPage>(`/api/public-bookings?slug=${encodeURIComponent(params.slug)}`)
      .then(setPage).catch((err: Error) => setError(err.message));
  }, [params.slug]);

  async function loadOpenings() {
    if (!serviceId || !date) return;
    const result = await requestJson<{ openings: string[] }>(`/api/public-bookings/openings?slug=${encodeURIComponent(params.slug)}&serviceId=${serviceId}&date=${date}`);
    setOpenings(result.openings ?? []);
  }

  async function book() {
    if (!serviceId || !time || !name || !phone || !accepted) return;
    setBusy(true);
    try {
      const result = await requestJson<{ confirmationToken: string }>("/api/public-bookings", {
        method: "POST",
        body: JSON.stringify({ slug: params.slug, serviceId, startsAt: time, contactName: name, contactPhone: phone, contactEmail: email || null, idempotencyKey: crypto.randomUUID(), policyAccepted: true }),
      });
      setConfirmation(result.confirmationToken);
    } catch (err) {
      setError((err as Error).message);
    } finally { setBusy(false); }
  }

  if (error) return <main className="p-6"><p className="type-body-muted">{error}</p></main>;
  if (!page) return <main className="p-6"><p className="type-body-muted">Loading booking page…</p></main>;
  if (confirmation) return (
    <main className="mx-auto max-w-lg p-6">
      <Card><CardHeader><CardTitle>Booking confirmed</CardTitle></CardHeader><CardContent>
        <p className="type-body">Your appointment was created. Save this confirmation link: <code>{confirmation}</code></p>
      </CardContent></Card>
    </main>
  );

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 p-4 md:p-6">
      <h1 className="type-item-title">{page.appearance.welcomeHeading ?? page.business.name}</h1>
      {page.appearance.introText ? <p className="type-body-muted">{page.appearance.introText}</p> : null}
      <Card><CardHeader><CardTitle>Choose a service</CardTitle></CardHeader><CardContent className="flex flex-col gap-2">
        {page.services.length === 0 ? <p className="type-body-muted">No services are available online.</p> : page.services.map((service) => (
          <button className="rounded-lg border p-3 text-left hover:bg-muted" key={service.id} onClick={() => setServiceId(service.id)}>
            <span className="type-item-title">{service.name}</span>
            <span className="ml-2 type-caption text-muted-foreground">{service.durationMinutes} min{service.priceMinor !== null ? ` · ${service.priceMinor} ${service.currency}` : ""}</span>
            {service.description ? <p className="mt-1 type-body-muted">{service.description}</p> : null}
          </button>
        ))}
      </CardContent></Card>
      {serviceId ? <Card><CardHeader><CardTitle>Choose a date and time</CardTitle></CardHeader><CardContent className="flex flex-col gap-2">
        <Input onChange={(e) => setDate(e.target.value)} type="date" value={date} />
        <Button onClick={loadOpenings} size="sm" variant="outline">Find times</Button>
        <div className="flex flex-wrap gap-2">{openings.map((slot) => <Button key={slot} onClick={() => setTime(slot)} size="sm" variant={time === slot ? "secondary" : "outline"}>{new Date(slot).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</Button>)}</div>
      </CardContent></Card> : null}
      {time ? <Card><CardHeader><CardTitle>Your details</CardTitle></CardHeader><CardContent className="flex flex-col gap-2">
        <Input onChange={(e) => setName(e.target.value)} placeholder="Full name" value={name} />
        <Input onChange={(e) => setPhone(e.target.value)} placeholder="Phone number" value={phone} />
        <Input onChange={(e) => setEmail(e.target.value)} placeholder="Email (optional)" value={email} />
        <label className="flex items-center gap-2 type-body"><input checked={accepted} onChange={(e) => setAccepted(e.target.checked)} type="checkbox" />I accept the booking policy</label>
        <Button disabled={busy || !accepted} onClick={book}>Confirm booking</Button>
      </CardContent></Card> : null}
    </main>
  );
}
