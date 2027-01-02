import { defineConfig, devices } from "@playwright/test";
import { IMPORT_KEY_HASH } from "./e2e/import-key";
import { FAMILY_URL, SETUP_CODE } from "./e2e/people";

const PORT = 3200;
const HEALTH = `http://localhost:${PORT}/api/health`;
/** Sign in the first person and Anna, for all other tests. */
const FIRST = /(first-person|anna)\.spec\.ts/;

const env = {
  // Values set here take precedence over .env.local.
  OPERATOR_NAME: "Erika Muster",
  IMPORT_KEY_HASH,
  ACCOUNT_NUMBER_KEY: "made-up-key-for-account-numbers-in-tests",
  PDF_PASSWORD_KEY: "ab".repeat(32),
  SETUP_CODE,
  NEXT_TELEMETRY_DISABLED: "1",
};

/**
 * Browser tests (Playwright) against a production build, on desktop and phone: one server with an empty in-memory
 * database, and one with the made-up family for what needs accounts.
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
      testMatch: /accessibility.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], colorScheme: "dark" },
    },
  ],
  webServer: [
    {
      command: `npm run build && npm run dev:sample -- next start --port ${PORT}`,
      url: HEALTH,
      // Never one that runs already: its database isn't empty.
      reuseExistingServer: false,
      timeout: 180_000,
      env: { ...env, SAMPLE_FAMILY: "none", LOCAL_DB_PORT: "54330" },
    },
    {
      // Uses the first one's build.
      command: `until curl -sf ${HEALTH}; do sleep 1; done; npm run dev:sample -- next start --port ${new URL(FAMILY_URL).port}`,
      url: `${FAMILY_URL}/api/health`,
      reuseExistingServer: false,
      timeout: 240_000,
      env: { ...env, LOCAL_DB_PORT: "54331" },
    },
  ],
});
