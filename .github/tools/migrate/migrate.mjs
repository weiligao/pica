// Applies the migrations in drizzle/ to DATABASE_URL: in release.yml to production, in ci.yml to an empty database.
// Usage, from the repo's root: node .github/tools/migrate/migrate.mjs
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { migrateChecked, UndeclaredChange } from "./checked.mjs";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
try {
  await client.connect();
  const count = await migrateChecked(drizzle(client), "drizzle");
  process.stdout.write(`${count} new migrations are applied\n`);
} catch (error) {
  if (error instanceof UndeclaredChange) {
    process.stderr.write(
      `::error::Nothing was saved: a migration changes ${error.message} without a line "-- Changes: …"\n`,
    );
  } else {
    // Only the code and what it is about: a message can quote a row, and everybody can read the log.
    const { code = "unknown", table, column, constraint } = error.cause ?? error;
    const about = [table, column, constraint].filter(Boolean).join(", ");
    process.stderr.write(`::error::The migration failed: ${code}${about && ` (${about})`}\n`);
  }
  process.exitCode = 1;
} finally {
  await client.end();
}
