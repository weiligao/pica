import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLocalDb } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { addSampleFigures } from "../../../scripts/sample-figures";

// What the app could do to the database at worst, with any query. That it can do enough is seen in the browser tests,
// whose servers use this user.

let client: Awaited<ReturnType<typeof createLocalDb>>["client"];
beforeAll(async () => {
  const local = await createLocalDb();
  client = local.client;
  await addSampleFigures(local.db, await addSampleFamily(local.db));
  await client.exec("SET SESSION AUTHORIZATION pica_web");
}, 60_000);
afterAll(() => client.close());

const REFUSED = "42501";
const codeOf = (query: string) =>
  client.exec(query).then(
    () => "allowed",
    (error: { code?: string }) => error.code,
  );

describe("the app's database user", () => {
  it("has only these rights of its own", async () => {
    const { rows } = await client.query<{ right: string }>(`
      SELECT relname || ': ' || string_agg(privilege, ', ' ORDER BY privilege) AS "right"
      FROM pg_class, unnest(ARRAY['DELETE', 'INSERT', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE']) AS privilege
      WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'v', 'm', 'S', 'p')
        AND has_table_privilege('pica_web', oid, privilege)
      GROUP BY relname ORDER BY relname`);
    expect(rows.map(({ right }) => right)).toEqual([
      "ceremonies: DELETE, INSERT, SELECT",
      "dry_runs: SELECT",
      "exchange_rates: INSERT, SELECT",
      "invitations: DELETE, INSERT, SELECT",
      "passkeys: DELETE, INSERT, SELECT",
      "price_indexes: INSERT, SELECT",
      "rate_limits: DELETE, INSERT, SELECT",
      "sessions: DELETE, INSERT, SELECT",
      "uploads: DELETE, INSERT, SELECT",
      "users: DELETE, INSERT, SELECT",
    ]);
    const { rows: columns } = await client.query<{ name: string }>(`
      SELECT attrelid::regclass || '.' || attname AS name FROM pg_attribute JOIN pg_class ON pg_class.oid = attrelid
      WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND attnum > 0 AND NOT attisdropped
        AND has_column_privilege('pica_web', attrelid, attnum, 'UPDATE') ORDER BY 1`);
    expect(columns.map(({ name }) => name)).toEqual([
      "passkeys.counter",
      "rate_limits.count",
      "sessions.expires_at",
      "users.recovery_code_hash",
      "users.totals_currency",
    ]);
  });

  it("is nobody special, and can become nobody but pica_app", async () => {
    const { rows } = await client.query(`
      SELECT rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls OR rolreplication OR rolinherit OR rolcanlogin AS special
      FROM pg_roles WHERE rolname = 'pica_web'`);
    expect(rows).toEqual([{ special: false }]);
    expect(await codeOf("SET ROLE postgres")).toBe(REFUSED);
    expect(await codeOf("SET ROLE pica_app; RESET ROLE")).toBe("allowed");
  });

  it("sees no figures without saying who asks", async () => {
    expect(await codeOf("SELECT * FROM payments")).toBe(REFUSED);
    expect(await codeOf("SELECT * FROM accounts")).toBe(REFUSED);
    await client.exec("SET ROLE pica_app");
    expect((await client.query("SELECT id FROM accounts")).rows).toEqual([]);
    await client.exec("RESET ROLE");
  });

  it("can't get around the lock or the import log, not even as the owner of the family", async () => {
    const attempts = [
      "ALTER TABLE accounts DISABLE ROW LEVEL SECURITY",
      "ALTER TABLE import_log DISABLE TRIGGER ALL",
      "SET session_replication_role = replica",
      "DROP TABLE changes",
      "CREATE TABLE mine (id int)",
      "GRANT pica_app TO postgres",
      "DELETE FROM import_log",
      "UPDATE statements SET closing = 0",
      "UPDATE users SET is_owner = true",
    ];
    for (const role of ["pica_web", "pica_app"]) {
      await client.exec(`SELECT set_config('app.user_id', 'anna', false); SET ROLE ${role}`);
      for (const attempt of attempts) {
        expect([role, attempt, await codeOf(attempt)]).toEqual([role, attempt, REFUSED]);
      }
      await client.exec("RESET ROLE");
    }
  });

  it("can't delete the owner", async () => {
    await client.exec("BEGIN; DELETE FROM users");
    expect((await client.query("SELECT name FROM users")).rows).toEqual([{ name: "Anna" }]);
    await client.exec("ROLLBACK");
  });
});
