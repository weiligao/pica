// Applies the migrations in drizzle/ to DATABASE_URL: in release.yml to production, in ci.yml to an empty database.
// Usage, from the repo's root: node .github/tools/migrate/migrate.mjs
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
try {
  await client.connect();
  await migrate(drizzle(client), { migrationsFolder: "drizzle" });
  process.stdout.write("All migrations are applied\n");
} catch (error) {
  // Only the code and what it is about: a message can quote a row, and everybody can read the log.
  const { code = "unknown", table, column, constraint } = error.cause ?? error;
  const about = [table, column, constraint].filter(Boolean).join(", ");
  process.stderr.write(`::error::The migration failed: ${code}${about && ` (${about})`}\n`);
  process.exitCode = 1;
} finally {
  await client.end();
}
