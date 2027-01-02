import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "@/server/db/schema";
import { addSampleFamily } from "./sample-family";
import { addSampleFigures } from "./sample-figures";

/** An empty in-memory Postgres with every migration applied. */
export async function createLocalDb() {
  const client = await PGlite.create();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  return { client, db };
}

/** The same behind a local address, for a server in another process. Returns the address for `APP_DATABASE_URL`. */
export async function serveLocalDb(port: number, withFamily: boolean): Promise<string> {
  const { client, db } = await createLocalDb();
  if (withFamily) {
    await addSampleFigures(db, await addSampleFamily(db));
  }
  // The address can't say who signs in here, so everybody is the app's user, with its few rights.
  await client.exec("SET ROLE pica_web");
  const server = new PGLiteSocketServer({ db: client, port, host: "127.0.0.1", maxConnections: 20 });
  await server.start();
  return `postgres://postgres@127.0.0.1:${port}/postgres`;
}

/** Empties the tables between tests, also the import log, which its trigger would refuse. */
export const emptyTables = (client: PGlite) =>
  client.exec(`
    SET session_replication_role = replica;
    TRUNCATE users, banks, documents, payee_categories, payee_properties, holding_classes, instruments, dry_runs, import_folders, pdf_passwords, suspicion_limits, properties, co_owners, tenancies, forecast_assumptions, change_log, uploads, rate_limits, exchange_rates, price_indexes CASCADE;
    SET session_replication_role = origin`);
