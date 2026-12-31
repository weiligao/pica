import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { expect, it } from "vitest";

const apply = (client: PGlite, name: string) => client.exec(readFileSync(`drizzle/${name}.sql`, "utf8"));

const migrations = () =>
  readdirSync("drizzle")
    .filter((file) => file.endsWith(".sql"))
    .map((file) => file.slice(0, -".sql".length))
    .sort();

async function applyAll(client: PGlite) {
  for (const name of migrations()) {
    await apply(client, name);
  }
}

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
    await applyAll(client);
    await client.exec(`INSERT INTO users (id, name, recovery_code_hash) VALUES ('anna', 'Anna', 'none')`);
    const namesFor = (userId: string) =>
      client.transaction(async (tx) => {
        await tx.query("SELECT set_config('app.user_id', $1, true), set_config('role', 'pica_app', true)", [userId]);
        return (await tx.query("SELECT name FROM users")).rows;
      });
    expect(await namesFor("anna")).toEqual([{ name: "Anna" }]);
    expect(await namesFor("nobody")).toEqual([]);
    await client.close();
  },
  60_000,
);

it("lets the version before 0.4.0 keep signing people up and inviting them", async () => {
  const client = await PGlite.create();
  await applyAll(client);
  await client.exec(`
    INSERT INTO users (id, name, recovery_code_hash) VALUES ('anna', 'Anna', 'none');
    INSERT INTO groups DEFAULT VALUES;
    INSERT INTO memberships (user_id, group_id) SELECT 'anna', id FROM groups;
    INSERT INTO people (user_id) VALUES ('anna');
    INSERT INTO invitations (token_hash, group_id, expires_at) SELECT 'none', id, now() FROM groups`);
  expect((await client.query("SELECT 1 FROM invitations")).rows).toHaveLength(1);
  await client.close();
}, 60_000);

it("makes the owner of who was first, and allows only one", async () => {
  const client = await PGlite.create();
  const files = migrations();
  const at = files.indexOf("0005_simpler-family");
  for (const name of files.slice(0, at)) {
    await apply(client, name);
  }
  await client.exec(`
    INSERT INTO users (id, name, recovery_code_hash, created_at) VALUES
      ('beat', 'Beat', 'none', '2027-01-01'), ('anna', 'Anna', 'none', '2026-12-31')`);
  await apply(client, "0005_simpler-family");
  expect((await client.query("SELECT id FROM users WHERE is_owner")).rows).toEqual([{ id: "anna" }]);
  await expect(client.exec("UPDATE users SET is_owner = true")).rejects.toThrow();
  await client.close();
}, 60_000);
