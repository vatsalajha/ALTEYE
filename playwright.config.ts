import { defineConfig, devices } from "@playwright/test";

const PORT = 3124;
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  use: { actionTimeout: 8_000, baseURL: `http://localhost:${PORT}`, timezoneId: "Asia/Kolkata", locale: "en-GB", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "phone", use: { ...devices["Pixel 7"] }, testMatch: /basics/ },
  ],
  webServer: {
    // Real records, and an empty store for reports and funds that is thrown away.
    command: `rm -rf .data/e2e && mkdir -p .data/e2e && node node_modules/next/dist/bin/next start -p ${PORT}`,
    env: { CIVIC_DB: "file:.data/e2e/civic.db", LOG_KEY_FILE: ".data/e2e/log.key", ADMIN_KEY: "e2e-moderator" },
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
  },
});
