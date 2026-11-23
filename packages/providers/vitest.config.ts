import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL("../../", import.meta.url));

export default defineConfig({
  resolve: { alias: {
    "@Callivio/shared": `${root}/packages/shared/src/index.ts`,
    "@Callivio/telemetry/node": `${root}/packages/telemetry/src/node.ts`,
    "@Callivio/telemetry": `${root}/packages/telemetry/src/index.ts`,
  } },
  test: { include: ["src/**/*.test.{ts,tsx}"] },
});

