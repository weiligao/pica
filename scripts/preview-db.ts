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
import { SAMPLE_RECOVERY_CODE } from "./sample-code";
import { addSampleFamily } from "./sample-family";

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

  const used = open.map(databaseOf);
  await connected(url, async (client) => {
    const { rows } = await client.query<{ datname: string }>("SELECT datname FROM pg_database");
    const old = rows.map(({ datname }) => datname).filter((name) => /^pr_\d+$/.test(name) && !used.includes(name));
    for (const name of new Set([...old, database])) {
      // FORCE: a preview that is open keeps connections.
      await client.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    }
    await client.query(`CREATE DATABASE ${database}`);
  });

  const own = new URL(url);
  own.pathname = `/${database}`;
  await connected(own.href, async (client) => {
    const db = drizzle(client, { schema });
    await migrate(db, { migrationsFolder: "drizzle" });
    await addSampleFamily(db);
  });
  process.stdout.write(`${database} is ready. Sign in as Anna on /recover with ${SAMPLE_RECOVERY_CODE}\n`);
}

void main();
