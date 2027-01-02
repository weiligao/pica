import "server-only";
import { sql } from "drizzle-orm";
import { DrizzleQueryError } from "drizzle-orm/errors";
import { drizzle } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import * as schema from "./schema";

/** For any Postgres driver Drizzle supports: pg in the app, PGlite in tests. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

let shared: Db | undefined;

/** Who may only do what the app needs (`drizzle/0016_web-user.sql`). */
const WEB_USER = "pica_web";

/** Shared by the requests a server instance handles. On Vercel, `APP_DATABASE_URL` is Neon's pooled address. */
function connect(): Db {
  const url = process.env.APP_DATABASE_URL;
  if (!url) {
    throw new Error("APP_DATABASE_URL is not set");
  }
  // The owner of the tables would work too, without the protection, and nobody would notice.
  if (process.env.VERCEL_ENV === "production" && new URL(url).username !== WEB_USER) {
    throw new Error(`APP_DATABASE_URL must sign in as ${WEB_USER}`);
  }
  // The local in-memory database mixes up connections that are used at the same time (scripts/dev-sample.ts).
  const pool = new Pool({ connectionString: url, max: Number(process.env.DATABASE_CONNECTIONS ?? 5) });
  // Neon suspends an idle database after 5 minutes and drops its connections. Without a listener, Node ends the process
  // then; the pool opens a new connection by itself.
  pool.on("error", (error) => {
    // eslint-disable-next-line no-console -- the one place a dropped connection is logged.
    console.error(`Idle database connection failed: ${error.message}`);
  });
  return drizzle(pool, { schema });
}

/** Tests only: use this database from now on. */
export function useDatabase(db: Db): void {
  shared = db;
}

/**
 * The only way to the database. Drizzle's errors quote the query with its values, such as names and amounts, and Next.js
 * logs what a route throws; so only Postgres's error code gets out.
 */
export async function withDb<T>(step: (db: Db) => Promise<T>): Promise<T> {
  shared ??= connect();
  try {
    return await step(shared);
  } catch (error) {
    if (error instanceof DrizzleQueryError) {
      const { code } = (error.cause ?? {}) as { code?: string };
      throw new Error(`Database query failed (${code ?? "no code"})`);
    }
    throw error;
  }
}

/** All of `step`, or nothing. */
export const inTransaction = <T>(step: (db: Db) => Promise<T>): Promise<T> => withDb((db) => db.transaction(step));

class RolledBack extends Error {
  constructor(readonly result: unknown) {
    super("Rolled back on purpose");
  }
}

/** Like `asUser`, but always undone: returns what `step` found out, and leaves the database as it was. */
export async function rehearseAs<T>(userId: string, step: (db: Db) => Promise<T>): Promise<T> {
  try {
    return await asUser(userId, async (db) => {
      throw new RolledBack(await step(db));
    });
  } catch (error) {
    if (error instanceof RolledBack) {
      return error.result as T;
    }
    throw error;
  }
}

/**
 * All of `step`, or nothing, with only what this user may do: Postgres itself shows a stranger nothing, and lets only
 * the owner change more than an account's details, also in a query that forgets to ask
 * (`drizzle/0005_simpler-family.sql`). The settings end with the transaction.
 *
 * The change history names `actorId`. It is null for what nobody does by hand, such as an import, and isn't the user
 * where Postgres sees the owner instead (`asOwner`).
 */
export const asUser = <T>(userId: string, step: (db: Db) => Promise<T>, actorId: string | null = userId): Promise<T> =>
  inTransaction(async (db) => {
    await db.execute(
      sql`SELECT set_config('app.user_id', ${userId}, true), set_config('app.actor_id', ${actorId ?? ""}, true), set_config('role', 'pica_app', true)`,
    );
    return step(db);
  });
