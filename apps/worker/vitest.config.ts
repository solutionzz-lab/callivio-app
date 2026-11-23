import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL("../../", import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@Callivio/agent-core": `${root}/packages/agent-core/src/index.ts`,
      "@Callivio/contracts": `${root}/packages/contracts/src/index.ts`,
      "@Callivio/db": `${root}/packages/db/src/index.ts`,
      "@Callivio/domain": `${root}/packages/domain/src/index.ts`,
      "@Callivio/jobs": `${root}/packages/jobs/src/index.ts`,
      "@Callivio/providers/ai/embeddingProvider": `${root}/packages/providers/src/ai/embeddingProvider.ts`,
      "@Callivio/providers/crawling/firecrawl": `${root}/packages/providers/src/crawling/firecrawl.ts`,
      "@Callivio/providers/crawling/urlSafety": `${root}/packages/providers/src/crawling/urlSafety.ts`,
      "@Callivio/providers/crypto/secretBox": `${root}/packages/providers/src/crypto/secretBox.ts`,
      "@Callivio/providers/crypto/signedPayload": `${root}/packages/providers/src/crypto/signedPayload.ts`,
      "@Callivio/providers/customHostnames/customHostnames": `${root}/packages/providers/src/customHostnames/customHostnames.ts`,
      "@Callivio/providers/customHostnames/fakeCustomHostnames": `${root}/packages/providers/src/customHostnames/fakeCustomHostnames.ts`,
      "@Callivio/providers/email/smtp": `${root}/packages/providers/src/email/smtp.ts`,
      "@Callivio/providers/calcom/calendar": `${root}/packages/providers/src/calcom/calendar.ts`,
      "@Callivio/providers/calendly/calendar": `${root}/packages/providers/src/calendly/calendar.ts`,
      "@Callivio/providers/calendar": `${root}/packages/providers/src/calendar.ts`,
      "@Callivio/providers/google/calendar": `${root}/packages/providers/src/google/calendar.ts`,
      "@Callivio/providers/instagram/instagram": `${root}/packages/providers/src/instagram/instagram.ts`,
      "@Callivio/providers/polar/polarBilling": `${root}/packages/providers/src/polar/polarBilling.ts`,
      "@Callivio/providers/stripe/fakeStripeConnect": `${root}/packages/providers/src/stripe/fakeStripeConnect.ts`,
      "@Callivio/providers/stripe/stripeConnect": `${root}/packages/providers/src/stripe/stripeConnect.ts`,
      "@Callivio/providers/storage/provider": `${root}/packages/providers/src/storage/provider.ts`,
      "@Callivio/providers/telephony": `${root}/packages/providers/src/telephony`,
      "@Callivio/providers/telnyx": `${root}/packages/providers/src/telnyx`,
      "@Callivio/providers/twilio": `${root}/packages/providers/src/twilio`,
      "@Callivio/providers/twilio/twilioProvider": `${root}/packages/providers/src/twilio/twilioProvider.ts`,
      "@Callivio/providers": `${root}/packages/providers/src/index.ts`,
      "@Callivio/shared": `${root}/packages/shared/src/index.ts`,
      "@Callivio/telemetry/node": `${root}/packages/telemetry/src/node.ts`,
      "@Callivio/telemetry": `${root}/packages/telemetry/src/index.ts`,
    },
  },
  test: {
    environment: "node",
    exclude: ["**/node_modules/**", "**/dist/**"],
  },
});

