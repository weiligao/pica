import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { expect, it } from "vitest";

const apply = (client: PGlite, name: string) => client.exec(readFileSync(`drizzle/${name}.sql`, "utf8"));

it("makes a person of everyone who signed up before there were people", async () => {
  const client = await PGlite.create();
  await apply(client, "0000_sign-in");
  await client.exec(`INSERT INTO users (id, name, recovery_code_hash) VALUES ('anna', 'Anna', 'none')`);
  await apply(client, "0001_people-and-accounts");
  const { rows } = await client.query("SELECT user_id, added_by, name FROM people");
  expect(rows).toEqual([{ user_id: "anna", added_by: null, name: null }]);
  await client.close();
}, 60_000);

it("makes one of who signed up after that but before the release that does it itself, and nobody twice", async () => {
  const client = await PGlite.create();
  for (const name of ["0000_sign-in", "0001_people-and-accounts", "0002_database-lock"]) {
    await apply(client, name);
  }
  await client.exec(`
    INSERT INTO users (id, name, recovery_code_hash) VALUES ('anna', 'Anna', 'none'), ('beat', 'Beat', 'none');
    INSERT INTO people (user_id) VALUES ('anna')`);
  await apply(client, "0003_missing-people");
  const { rows } = await client.query("SELECT user_id FROM people ORDER BY user_id");
  expect(rows).toEqual([{ user_id: "anna" }, { user_id: "beat" }]);
  await client.close();
}, 60_000);

it.each([
  ["makes the role", ""],
  [
    "finds it, from another database on the same server",
    "CREATE ROLE pica_app; GRANT pica_app TO owner WITH ADMIN OPTION",
  ],
])(
  "sets up the lock as a user with few rights, as on Neon, who %s",
  async (_, before) => {
    const client = await PGlite.create();
    await client.exec(`CREATE ROLE owner CREATEROLE; ALTER SCHEMA public OWNER TO owner; ${before}`);
    await client.exec("SET SESSION AUTHORIZATION owner");
    for (const name of ["0000_sign-in", "0001_people-and-accounts", "0002_database-lock"]) {
      await apply(client, name);
    }
    await client.exec(`
    INSERT INTO users (id, name, recovery_code_hash) VALUES ('anna', 'Anna', 'none'), ('dora', 'Dora', 'none');
    INSERT INTO people (user_id) VALUES ('anna'), ('dora');
    INSERT INTO groups DEFAULT VALUES;
    INSERT INTO memberships (user_id, group_id) SELECT 'anna', id FROM groups`);
    const { rows } = await client.transaction(async (tx) => {
      await tx.query("SELECT set_config('app.user_id', 'anna', true), set_config('role', 'pica_app', true)");
      return tx.query("SELECT user_id FROM people");
    });
    expect(rows).toEqual([{ user_id: "anna" }]);
    await client.close();
  },
  60_000,
);
