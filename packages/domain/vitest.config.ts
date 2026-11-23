import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL("../../", import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@Callivio/contracts": `${root}/packages/contracts/src/index.ts`,
      "@Callivio/db": `${root}/packages/db/src/index.ts`,
      "@Callivio/providers/telephony": `${root}/packages/providers/src/telephony`,
      "@Callivio/providers/telnyx": `${root}/packages/providers/src/telnyx`,
      "@Callivio/providers/twilio": `${root}/packages/providers/src/twilio`,
      "@Callivio/providers/calendar": `${root}/packages/providers/src/calendar.ts`,
      "@Callivio/providers/crawling/urlSafety": `${root}/packages/providers/src/crawling/urlSafety.ts`,
      "@Callivio/providers/crypto/secretBox": `${root}/packages/providers/src/crypto/secretBox.ts`,
      "@Callivio/providers/crypto/signedPayload": `${root}/packages/providers/src/crypto/signedPayload.ts`,
      "@Callivio/providers/customHostnames/customHostnames": `${root}/packages/providers/src/customHostnames/customHostnames.ts`,
      "@Callivio/providers/customHostnames/fakeCustomHostnames": `${root}/packages/providers/src/customHostnames/fakeCustomHostnames.ts`,
      "@Callivio/providers/stripe/fakeStripeConnect": `${root}/packages/providers/src/stripe/fakeStripeConnect.ts`,
      "@Callivio/shared": `${root}/packages/shared/src/index.ts`,
      "@Callivio/telemetry/node": `${root}/packages/telemetry/src/node.ts`,
      "@Callivio/telemetry": `${root}/packages/telemetry/src/index.ts`,
    },
  },
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    environment: "node",
  },
});

