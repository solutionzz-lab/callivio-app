import { headers } from "next/headers";

import { ChatWidgetSurface } from "@/components/chat-widget-surface";

export default async function ChatWidgetPage() {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:13000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  const appOrigin = (process.env.APP_BASE_URL ?? `${protocol}://${host}`).replace(/\/$/, "");
  return <ChatWidgetSurface appOrigin={appOrigin} />;
}
