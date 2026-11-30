import { count, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { apiKeys, billingAccounts, calendarConnections, phoneNumbers, webhookEndpoints } from "@Callivio/db";
import { operatorRoute } from "@/lib/operator-request";

export const dynamic = "force-dynamic";

type Health = { id: string; name: string; category: string; status: "healthy" | "degraded" | "authentication_required" | "disconnected" | "unknown"; detail: string };

/** Local, non-blocking integration health from stored provider state. No provider API calls. */
export const GET = operatorRoute(async ({ businessId, transaction }) => transaction(async (tx) => {
  const [calendars, endpoints, phones, billing, keys] = await Promise.all([
    tx.select({ provider: calendarConnections.provider, status: calendarConnections.status, lastSyncError: calendarConnections.lastSyncError, lastSyncedAt: calendarConnections.lastSyncedAt, disconnectedAt: calendarConnections.disconnectedAt }).from(calendarConnections).where(eq(calendarConnections.businessId, businessId)),
    tx.select({ status: webhookEndpoints.status, failures: webhookEndpoints.consecutiveFailures, lastSuccessAt: webhookEndpoints.lastSuccessAt }).from(webhookEndpoints).where(eq(webhookEndpoints.businessId, businessId)),
    tx.select({ value: count() }).from(phoneNumbers).where(eq(phoneNumbers.businessId, businessId)),
    tx.select({ state: billingAccounts.subscriptionState, plan: billingAccounts.plan }).from(billingAccounts).where(eq(billingAccounts.businessId, businessId)).limit(1),
    tx.select({ value: count() }).from(apiKeys).where(eq(apiKeys.businessId, businessId)),
  ]);

  const health: Health[] = [];
  for (const provider of ["google", "calcom", "calendly"] as const) {
    const connection = calendars.find((item) => item.provider === provider);
    if (!connection || connection.disconnectedAt) health.push({ id: provider, name: provider === "google" ? "Google Calendar" : provider === "calcom" ? "Cal.com" : "Calendly", category: "calendar", status: "disconnected", detail: "Not connected." });
    else {
      const error = connection.lastSyncError ?? "";
      const status: Health["status"] = /reconnect|unauthor|expired|401|403/i.test(error) ? "authentication_required" : connection.status === "error" || error ? "degraded" : "healthy";
      health.push({ id: provider, name: provider === "google" ? "Google Calendar" : provider === "calcom" ? "Cal.com" : "Calendly", category: "calendar", status, detail: error ? "Provider reported an error; see the integration card for details." : connection.lastSyncedAt ? "Last sync recorded." : "Connected; no sync recorded yet." });
    }
  }
  const failingEndpoints = endpoints.filter((item) => item.status === "enabled" && item.failures > 0).length;
  health.push({ id: "webhooks", name: "Webhooks", category: "developer", status: failingEndpoints ? "degraded" : endpoints.length ? "healthy" : "disconnected", detail: failingEndpoints ? `${failingEndpoints} endpoint(s) with recent delivery failures.` : endpoints.length ? `${endpoints.length} endpoint(s) configured.` : "No endpoints configured." });
  const activePhones = Number(phones[0]?.value ?? 0);
  health.push({ id: "telephony", name: "Telephony", category: "telephony", status: activePhones ? "healthy" : "disconnected", detail: `${activePhones} active number(s). Carrier-level health is not probed here.` });
  health.push({ id: "billing", name: "Billing provider", category: "payments", status: billing[0]?.state === "active" || billing[0]?.state === "trialing" ? "healthy" : billing[0]?.state ? "degraded" : "unknown", detail: billing[0]?.plan ? `Plan: ${billing[0].plan}.` : "No billing account." });
  health.push({ id: "api_keys", name: "API access", category: "developer", status: Number(keys[0]?.value ?? 0) ? "healthy" : "disconnected", detail: `${Number(keys[0]?.value ?? 0)} key(s).` });
  health.push({ id: "communication", name: "Email & SMS", category: "communication", status: "unknown", detail: "Provider credentials are deployment-managed; no live probe is performed." });
  health.push({ id: "automation", name: "Zapier & MCP", category: "automation", status: "unknown", detail: "Uses the v1 API and OAuth grants; no live probe is performed." });

  return NextResponse.json({ integrations: health, checkedAt: new Date().toISOString(), note: "Statuses come from stored local state, not live provider health checks." });
}));
