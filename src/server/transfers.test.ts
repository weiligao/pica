import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { createLocalDb, emptyTables } from "../../scripts/local-db";
import { addSampleFamily } from "../../scripts/sample-family";
import { addSampleFigures } from "../../scripts/sample-figures";
import { setCategory } from "./categories";
import { useDatabase } from "./db/client";
import { accounts, payments, statements } from "./db/schema";
import { oneSidedTransfers, transfersBetweenPeople, transfersFor } from "./transfers";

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

const idOf = async (text: string) =>
  (await local.db.select({ id: payments.id }).from(payments).where(eq(payments.text, text)))[0]?.id ?? "";
/** The card's bill, paid from the everyday account three days before the card shows it. */
const sides = async () => {
  return { paid: await idOf("Kartenabrechnung 4321"), received: await idOf("Zahlung erhalten, danke") };
};

it("leads from each side to the other account, and a stranger to nothing", async () => {
  const { paid, received } = await sides();
  const transfers = await transfersFor("beat");
  // The rest is between people, see below.
  expect(transfers.size).toBe(12);
  expect(transfers.get(paid)?.account).toMatchObject({ type: "card", lastDigits: "4321" });
  expect(transfers.get(received)?.account).toMatchObject({ type: "everyday", lastDigits: "1234" });
  expect(await transfersFor("nobody")).toEqual(new Map());
});

it("is none anymore once somebody chooses another category", async () => {
  const { paid, received } = await sides();
  await setCategory("beat", received, "shopping", false);
  const transfers = await transfersFor("anna");
  expect(transfers.has(paid) || transfers.has(received)).toBe(false);
});

it("counts as between people only what went from one's account to another's", async () => {
  const { flows, ...unknown } = await transfersBetweenPeople("beat");
  const shown = flows.map(({ from, to, day, currency, sum }) => ({ from: from.name, to: to.name, day, currency, sum }));
  expect(shown.sort((a, b) => a.day.localeCompare(b.day))).toEqual([
    { from: "Anna", to: "Beat", day: "2026-11-10", currency: "EUR", sum: "200.00" },
    { from: "Anna", to: "Cora", day: "2026-11-12", currency: "EUR", sum: "150.00" },
    { from: "Beat", to: "Cora", day: "2026-11-16", currency: "EUR", sum: "120.00" },
    { from: "Beat", to: "Anna", day: "2026-11-20", currency: "EUR", sum: "80.00" },
    { from: "Cora", to: "Anna", day: "2026-11-25", currency: "EUR", sum: "50.00" },
  ]);
  // Nobody has said yet whose the card is.
  expect(unknown).toEqual({
    withoutHolder: ["2026-09-25"],
    withoutOtherSide: [],
    period: { firstDay: "2025-11-01", lastDay: "2026-11-30" },
  });

  await local.db.update(accounts).set({ holderId: "anna" }).where(eq(accounts.type, "card"));
  expect(await transfersBetweenPeople("beat")).toMatchObject({ flows: { length: 5 }, withoutHolder: [] });
  await local.db.update(accounts).set({ holderId: "beat" }).where(eq(accounts.type, "card"));
  expect((await transfersBetweenPeople("beat")).flows).toHaveLength(6);
});

it("says how many have no other side, and tells a stranger nothing", async () => {
  await local.db.delete(payments).where(eq(payments.amount, "200.00"));
  expect(await transfersBetweenPeople("anna")).toMatchObject({
    flows: { length: 4 },
    withoutOtherSide: ["2026-11-10"],
  });
  expect(await transfersBetweenPeople("nobody")).toEqual({
    ...{ flows: [], withoutHolder: [], withoutOtherSide: [], period: null },
  });
});

it("finds a transfer to an account whose statement is missing", async () => {
  const change = { text: "Übertrag …2468", category: "family_transfer" } as const;
  await local.db.update(payments).set(change).where(eq(payments.text, "Laden an der Ecke"));
  // Its statement covers the day, so that it is something else.
  expect(await oneSidedTransfers("anna")).toEqual([]);

  const [savings] = await local.db.select({ id: accounts.id }).from(accounts).where(eq(accounts.lastDigits, "2468"));
  const ofSavings = eq(statements.accountId, savings?.id ?? "");
  await local.db.delete(statements).where(and(ofSavings, eq(statements.lastDay, "2026-11-30")));
  expect(await oneSidedTransfers("anna")).toMatchObject([
    {
      payment: { day: "2026-11-14", amount: "-45.60" },
      account: { lastDigits: "1234" },
      other: { lastDigits: "2468" },
    },
  ]);
  expect(await oneSidedTransfers("nobody")).toEqual([]);
});
