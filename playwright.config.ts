import { defineConfig, devices } from "@playwright/test";
import { IMPORT_KEY_HASH } from "./e2e/import-key";
import { SETUP_CODE } from "./e2e/people";

const PORT = 3200;
/** Signs up the first person, for all other tests. */
const FIRST = /first-person\.spec\.ts/;

/**
 * Browser tests (Playwright) against a production build, on desktop and phone, with an empty in-memory database.
 *
 * Pages may not send requests to other sites (`e2e/fixtures.ts`).
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "de-CH",
    timezoneId: "Europe/Zurich",
    trace: "retain-on-failure",
    // Claude Code's cloud sessions come with a Chromium that is rarely the build this Playwright
    // version looks for. CI and local runs use the matching one.
    launchOptions: process.env.CLAUDE_CODE_REMOTE ? { executablePath: "/opt/pw-browsers/chromium" } : {},
  },
  projects: [
    { name: "setup", testMatch: FIRST },
    { name: "desktop", testIgnore: FIRST, dependencies: ["setup"], use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", testIgnore: FIRST, dependencies: ["setup"], use: { ...devices["Pixel 7"] } },
    // Dark mode: the axe scans run again, so contrast is checked in both color schemes.
    {
      name: "dark-desktop",
      dependencies: ["setup"],
      testMatch: /accessibility\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], colorScheme: "dark" },
    },
  ],
  webServer: {
    command: `npm run build && npm run dev:sample -- next start --port ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    // Never one that runs already: its database isn't empty.
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      // Values set here take precedence over .env.local.
      OPERATOR_NAME: "Erika Muster",
      IMPORT_KEY_HASH,
      SETUP_CODE,
      SAMPLE_FAMILY: "none",
      LOCAL_DB_PORT: "54330",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
