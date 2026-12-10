import { defineConfig, devices } from "@playwright/test";

/**
 * Runs against `next start` on :3000 with the seeded demo database.
 * Uses the system Edge by default, so no browser download is needed.
 * `E2E_BROWSER=chromium` uses Playwright's own Chromium instead (CI, Linux
 * containers): `npx playwright install chromium` once.
 */
const channel = process.env.E2E_BROWSER === "chromium" ? undefined : "msedge";
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    channel,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "desktop",
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"], channel, storageState: "e2e/.auth/alex.json" },
      testIgnore: [/mobile\.spec\.ts/, /auth\.setup\.ts/],
    },
    {
      name: "mobile",
      dependencies: ["setup"],
      use: { ...devices["Pixel 7"], channel, isMobile: false, storageState: "e2e/.auth/alex.json" },
      testMatch: /mobile\.spec\.ts/,
    },
  ],
  webServer: process.env.E2E_NO_SERVER
    ? undefined
    : {
        command: "npm run start",
        url: "http://localhost:3000/login",
        reuseExistingServer: true,
        timeout: 60_000,
      },
});
