import { defineConfig } from "drizzle-kit";

/**
 * Drizzle Kit: `npm run db:generate` writes a migration for a schema change (no database
 * needed). Production is migrated only by GitHub Actions (release.yml), never by hand or with
 * `drizzle-kit push`.
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
  strict: true,
  verbose: true,
});
