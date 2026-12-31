import { defineConfig, devices } from "@playwright/test";

/**
 * The labs sandbox Worker (workers/labs-sandbox) against hostile lab code, in three browser engines.
 * It needs only the Worker: the test serves its own parent page. Locally it reuses a running
 * `npm run labs:sandbox`.
 *
 *   npm run test:labs:sandbox
 */
const sandboxURL = process.env.LABS_SANDBOX_URL ?? "http://127.0.0.1:8799";

export default defineConfig({
  testDir: "./e2e",
  testMatch: /labs-sandbox\.spec\.ts/,
  fullyParallel: true,
  retries: 0,
  timeout: 30_000,
  reporter: [["list"]],
  use: { trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: process.env.LABS_SANDBOX_URL
    ? undefined
    : {
        command: "npm run labs:sandbox -- --ip 127.0.0.1",
        url: `${sandboxURL}/host`,
        reuseExistingServer: true,
        timeout: 60_000,
      },
});
