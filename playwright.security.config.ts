import { defineConfig, devices } from "@playwright/test";

/**
 * Browser-boundary checks that need only the storefront (no backend or seeded data).
 * Locally it reuses the running dev server; CI starts one on port 3000.
 */
const baseURL = process.env.E2E_FRONT_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "./e2e",
  testMatch: /security-.*\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.E2E_FRONT_URL
    ? undefined
    : {
        command: "npm run dev",
        // Readiness only: unlike the home page, this route answers without a backend.
        url: `${baseURL}/api/version`,
        reuseExistingServer: true,
        timeout: 180_000,
      },
});
