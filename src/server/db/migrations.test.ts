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
