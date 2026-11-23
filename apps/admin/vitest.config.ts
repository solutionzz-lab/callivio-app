import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL("../../", import.meta.url));
const src = fileURLToPath(new URL("./src", import.meta.url));

export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  resolve: {
    alias: {
      "@Callivio/shared/product-capabilities": `${root}/packages/shared/src/product-capabilities.ts`,
      "@Callivio/shared/plan-cards": `${root}/packages/shared/src/planCards.ts`,
      "@Callivio/shared/plan-comparison": `${root}/packages/shared/src/planComparison.ts`,
      "@Callivio/shared": `${root}/packages/shared/src/index.ts`,
      "@Callivio/contracts": `${root}/packages/contracts/src/index.ts`,
      "@Callivio/db": `${root}/packages/db/src/index.ts`,
      "@Callivio/domain": `${root}/packages/domain/src/index.ts`,
      "@Callivio/jobs": `${root}/packages/jobs/src/index.ts`,
      "@Callivio/agent-core": `${root}/packages/agent-core/src`,
      "@Callivio/providers/calendar": `${root}/packages/providers/src/calendar.ts`,
      "@Callivio/providers/storage/local": `${root}/packages/providers/src/storage/local.ts`,
      "@Callivio/providers/crawling/urlSafety": `${root}/packages/providers/src/crawling/urlSafety.ts`,
      "@Callivio/providers/crypto/secretBox": `${root}/packages/providers/src/crypto/secretBox.ts`,
      "@Callivio/providers/crypto/signedPayload": `${root}/packages/providers/src/crypto/signedPayload.ts`,
      "@Callivio/providers/storage/provider": `${root}/packages/providers/src/storage/provider.ts`,
      "@Callivio/providers/stripe/stripeConnect": `${root}/packages/providers/src/stripe/stripeConnect.ts`,
      "@Callivio/providers/stripe/fakeStripeConnect": `${root}/packages/providers/src/stripe/fakeStripeConnect.ts`,
      "@Callivio/providers/telephony": `${root}/packages/providers/src/telephony`,
      "@Callivio/providers/telnyx": `${root}/packages/providers/src/telnyx`,
      "@Callivio/providers/twilio": `${root}/packages/providers/src/twilio`,
      "@Callivio/providers/twilio/webhookSecurity": `${root}/packages/providers/src/twilio/webhookSecurity.ts`,
      "@Callivio/telemetry/node": `${root}/packages/telemetry/src/node.ts`,
      "@Callivio/telemetry/browser": `${root}/packages/telemetry/src/browser.ts`,
      "@Callivio/telemetry/testing": `${root}/packages/telemetry/src/testing.ts`,
      "@Callivio/telemetry": `${root}/packages/telemetry/src/index.ts`,
      "@": src,
    },
  },
  test: {
    environment: "node",
    exclude: ["**/node_modules/**", "**/.git/**", "**/.next/**"],
    setupFiles: ["./vitest.setup.ts"],
    // Component suites drive user-event and route navigation; the 5s default is
    // flaky when all workspaces run concurrently under `pnpm -r test`.
    testTimeout: 20000,
    hookTimeout: 20000,
  },
});

