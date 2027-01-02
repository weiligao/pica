import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import type { Category } from "@/lib/categories";
import { accountsFor } from "@/server/accounts";
import { assetsInYears } from "@/server/asset-returns";
import { useDatabase } from "@/server/db/client";
import {
  documents,
  exchangeRates,
  payeeProperties,
  payments,
  properties,
  propertyShares,
  propertyValues,
  statements,
} from "@/server/db/schema";

// With a real database, as what counts as interest, rent or a cost is decided there.
let local: Awaited<ReturnType<typeof createLocalDb>>;
let family: Awaited<ReturnType<typeof addSampleFamily>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  await emptyTables(local.client);
  family = await addSampleFamily(local.db);
});

async function addYear(
  accountId: string,
  [opening, closing]: [string, string],
  rows: [string, string, string, Category][],
) {
  const id = crypto.randomUUID();
  await local.db.insert(documents).values({ id, onedriveId: id, name: "a.pdf", folder: "x", status: "filed" });
  const days = { firstDay: "2025-01-01", lastDay: "2025-12-31" };
  await local.db.insert(statements).values({ id, accountId, documentId: id, ...days, opening, closing });
  await local.db.insert(payments).values(
    rows.map(([day, payee, amount, category], position) => ({
      ...{ statementId: id, position, day, text: payee, payee, amount, category },
    })),
  );
}
const earned = async (currency = "CHF", today = "2026-01-02") =>
  (await assetsInYears("anna", await accountsFor("anna"), currency, today)).map(
    ({ kind, year, holderId, earned: own }) => [kind, year, holderId, own && Number(own.gain) / 100],
  );

it("compares savings with everybody's part of a property", async () => {
  await addYear(family.beatSavings, ["10000.00", "10100.00"], [["2025-12-31", "Bank", "100.00", "investment_income"]]);
  const id = crypto.randomUUID();
  await local.db.insert(properties).values({ id, name: "Wohnung", kind: "flat", country: "CH", currency: "CHF" });
  const half = { propertyId: id, firstDay: "2020-01-01", numerator: 1, denominator: 2 };
  await local.db.insert(propertyShares).values([
    { ...half, userId: "anna" },
    { ...half, userId: "beat" },
  ]);
  await local.db
    .insert(propertyValues)
    .values([{ propertyId: id, day: "2024-01-01", value: "500000.00", source: "estimate" }]);
  // Neither rent nor a new value says what it earned.
  expect(await earned()).toEqual([
    ["savings", "2025", "beat", 100],
    ["property", "2025", "anna", null],
    ["property", "2025", "beat", null],
  ]);

  await addYear(
    family.everyday,
    ["0.00", "9000.00"],
    [
      ["2025-03-01", "Mieterin", "10000.00", "rental_income"],
      ["2025-04-01", "Verwaltung", "-1000.00", "property_upkeep"],
    ],
  );
  await local.db.insert(payeeProperties).values(["mieterin", "verwaltung"].map((payee) => ({ payee, propertyId: id })));
  expect((await earned()).slice(1)).toEqual([
    ["property", "2025", "anna", 4500],
    ["property", "2025", "beat", 4500],
  ]);
  // A year that isn't over says too little.
  expect(await earned("CHF", "2025-12-31")).toEqual([]);
});

it("counts the exchange rate, and has no return without one", async () => {
  await addYear(family.beatSavings, ["10000.00", "9999.00"], [["2025-12-31", "Bank", "-1.00", "investment_income"]]);
  expect(await earned("EUR")).toEqual([["savings", "2025", "beat", null]]);
  await local.db.insert(exchangeRates).values([
    { day: "2025-01-01", currency: "CHF", perEuro: "1" },
    { day: "2025-12-31", currency: "CHF", perEuro: "0.8" },
  ]);
  expect(await earned("EUR")).toEqual([["savings", "2025", "beat", 2498.75]]);
});
