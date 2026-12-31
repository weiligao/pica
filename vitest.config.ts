import { resolve } from "path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": resolve(__dirname, "src"),
    },
  },
  test: {
    // Unit tests only; browser tests in e2e/ run with Playwright (npm run test:e2e).
    include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.mjs"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.{ts,tsx}", "src/app/globals.css"],
      // Logic layers must stay well tested. Pages and components are covered by the
      // browser tests (e2e/) instead and have no floor here.
      thresholds: {
        "src/lib/**": { lines: 90, branches: 90, functions: 90, statements: 90 },
      },
    },
  },
});
