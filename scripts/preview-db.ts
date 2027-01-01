/**
 * `npm run db:preview -- <PR number> [numbers of the open PRs]`: makes the PR's preview database from scratch, with every
 * migration and the made-up family, and drops those of PRs that are closed. Run by ci.yml.
 *
 * `DATABASE_URL` is a Postgres only for previews, with one database per PR; never the family's own.
 */
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";
import * as schema from "@/server/db/schema";
import { SAMPLE_CODES } from "./sample-code";
import { addSampleFamily } from "./sample-family";
import { addSampleFigures } from "./sample-figures";

/** Postgres's code for a database with connections. */
const IN_USE = "55006";

async function connected(url: string, step: (client: Client) => Promise<void>) {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await step(client);
  } finally {
    await client.end();
  }
}

/** Only digits get into the SQL and the address. */
function databaseOf(pullRequest: string) {
  if (!/^\d+$/.test(pullRequest)) {
    throw new Error("Not a PR number");
  }
  return `pr_${pullRequest}`;
}

async function main() {
  const [pullRequest = "", ...open] = process.argv.slice(2);
  const database = databaseOf(pullRequest);
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set: add the secret PREVIEW_DATABASE_URL (docs/ARCHITECTURE.md)");
  }

  const used = [database, ...open.map(databaseOf)];
  await connected(url, async (client) => {
    const { rows } = await client.query<{ datname: string }>("SELECT datname FROM pg_database");
    const existing = rows.map(({ datname }) => datname).filter((name) => /^pr_\d+$/.test(name));
    // A preview that is open keeps connections. Not DROP … WITH (FORCE): it would also have to end the host's own.
    await client.query(
      "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename = current_user AND datname = ANY($1)",
      [existing.filter((name) => name === database || !used.includes(name))],
    );
    for (const name of existing.filter((name) => !used.includes(name))) {
      await client.query(`DROP DATABASE ${name}`).catch((error: unknown) => {
        if ((error as { code?: string }).code !== IN_USE) {
          throw error;
        }
        process.stdout.write(`${name} is still in use; the next run tries again\n`);
      });
    }
    if (!existing.includes(database)) {
      await client.query(`CREATE DATABASE ${database}`);
    }
  });

  const own = new URL(url);
  own.pathname = `/${database}`;
  await connected(own.href, async (client) => {
    // Emptied rather than dropped, which the host's own connections could prevent.
    await client.query("DROP SCHEMA IF EXISTS drizzle, public CASCADE; CREATE SCHEMA public");
    const db = drizzle(client, { schema });
    await migrate(db, { migrationsFolder: "drizzle" });
    await addSampleFigures(db, await addSampleFamily(db));
  });
  process.stdout.write(
    `${database} is ready. Sign in on /recover, as Anna with ${SAMPLE_CODES.anna} or as Beat with ${SAMPLE_CODES.beat}\n`,
  );
}

void main();
