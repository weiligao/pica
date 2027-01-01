import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { createLocalDb, emptyTables } from "../../scripts/local-db";
import { addSampleFamily } from "../../scripts/sample-family";
import { addSampleFigures } from "../../scripts/sample-figures";
import { setCategory } from "./categories";
import { useDatabase } from "./db/client";
import { payments } from "./db/schema";
import { transfersFor } from "./transfers";

let local: Awaited<ReturnType<typeof createLocalDb>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  await emptyTables(local.client);
  await addSampleFigures(local.db, await addSampleFamily(local.db));
});

/** The card's bill, paid from the everyday account three days before the card shows it. */
const sides = async () => {
  const idOf = async (text: string) =>
    (await local.db.select({ id: payments.id }).from(payments).where(eq(payments.text, text)))[0]?.id ?? "";
  return { paid: await idOf("Kartenabrechnung 4321"), received: await idOf("Zahlung erhalten, danke") };
};

it("leads from each side to the other account, and a stranger to nothing", async () => {
  const { paid, received } = await sides();
  const transfers = await transfersFor("beat");
  expect([...transfers.keys()].sort()).toEqual([paid, received].sort());
  expect(transfers.get(paid)?.account).toMatchObject({ type: "card", lastDigits: "4321" });
  expect(transfers.get(received)?.account).toMatchObject({ type: "everyday", lastDigits: "1234" });
  expect(await transfersFor("nobody")).toEqual(new Map());
});

it("is none anymore once somebody chooses another category", async () => {
  const { received } = await sides();
  await setCategory("beat", received, "shopping", false);
  expect(await transfersFor("anna")).toEqual(new Map());
});
