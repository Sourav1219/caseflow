/**
 * Playwright smoke tests: one per role (log in → main action → log out), in e2e/.
 * They run against the app as it is: start Django (with `seed_demo` data) and `pnpm dev` first, then
 * `pnpm test:e2e`. E2E_BASE_URL points elsewhere; PW_CHANNEL=chrome uses the installed Chrome browser
 * instead of Playwright's Chromium (`pnpm exec playwright install chromium`).
 */
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  // The login throttle allows 5 sign-ins a minute per address; the suite signs in 5 times, in order.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], channel: process.env.PW_CHANNEL || undefined },
    },
  ],
});
