import { defineConfig } from "vitest/config";

// Core's own tests: pure domain and application logic, no database.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
