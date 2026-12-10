import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "packages/*/src/**/*.test.ts"],
    environment: "node",
    // `npm run test:coverage`: the layers every client depends on (use cases, the API client, the
    // web/HTTP adapters). The floors sit just under today's numbers: raise them as tests are added.
    coverage: {
      provider: "v8",
      include: ["packages/core/src/**/*.ts", "src/interface/**/*.ts"],
      exclude: ["**/*.test.ts"],
      reporter: ["text-summary", "html"],
      thresholds: { statements: 80, branches: 75, functions: 70, lines: 80 },
    },
  },
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
});
