import { eq, like } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import type { Category } from "@/lib/categories";
import { createLocalDb, emptyTables } from "../../scripts/local-db";
import { addSampleFamily } from "../../scripts/sample-family";
import { addSampleFigures } from "../../scripts/sample-figures";
import { useDatabase } from "./db/client";
import { accounts, borrowerPeople, companyExpenses, payeeProperties, payments, propertyShares } from "./db/schema";
import { paidForOthers } from "./paid-for-others";
import { rentOf } from "./property-payments";
import { propertiesFor } from "./accounts";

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

const flowsOf = async (text: string) =>
  (await paidForOthers("beat")).flows
    .filter((flow) => flow.text.includes(text))
    .map(({ kind, from, to, sum, what, whole, properties }) => ({
      ...{ kind, from: from.name, to: to.name, sum, what, whole, properties },
    }));
/** A payment next to the rent, on Anna's account. */
const addPayment = async (day: string, amount: string, category: Category | null) => {
  const [rent] = await local.db.select().from(payments).where(like(payments.text, "%Petra Beispiel%")).limit(1);
  await local.db.insert(payments).values({
    ...{ statementId: rent?.statementId ?? "", position: 90, day, amount, category, text: "Belastung Hypothek" },
  });
};

it("splits rents and costs by the shares, for a flat and its space as one amount", async () => {
  const properties = ["Wohnung am See", "Parkplatz am See"];
  const rent = {
    kind: "received",
    from: "Beat",
    to: "Anna",
    sum: "1200.00",
    what: "rent",
    whole: "2400.00",
    properties,
  };
  expect(await flowsOf("Petra")).toEqual([rent, rent, rent, rent]);
  const cost = { kind: "paid", from: "Anna", to: "Beat", sum: "275.00", what: "cost", whole: "-550.00" };
  expect(await flowsOf("Hausverwaltung")).toEqual(
    [cost, cost, cost].map((each) => ({ ...each, properties: ["Wohnung am See"] })),
  );
});

it("splits interest assigned to a property, without who isn't of the family, and the property ignores it", async () => {
  expect(await flowsOf("Bergwohnung")).toEqual([
    {
      ...{ kind: "paid", from: "Beat", to: "Cora", sum: "30.00", what: "interest", whole: "-90.00" },
      properties: ["Wohnung in den Bergen"],
    },
  ]);
  const all = await propertiesFor("anna");
  const other = all.find(({ name }) => name === "Wohnung in den Bergen");
  expect(other && (await rentOf("anna", other, all))).toBeNull();
});

it("finds the interest in a mortgage's payment by the bank's document, and splits it as printed there", async () => {
  await addPayment("2026-12-30", "-4062.50", "loan_payment");
  const interest = { kind: "paid", from: "Anna", to: "Beat", sum: "781.25", what: "interest", whole: "-1562.50" };
  const properties = ["Wohnung am See", "Parkplatz am See"];
  expect(await flowsOf("Belastung")).toEqual([{ ...interest, properties }]);
  // Without who the printed names are, by the shares in each property, rounded for each.
  await local.db.delete(borrowerPeople);
  await local.db.update(propertyShares).set({ userId: "cora" }).where(eq(propertyShares.userId, "beat"));
  expect(await flowsOf("Belastung")).toEqual([{ ...interest, to: "Cora", sum: "781.26", properties }]);
});

it("uses the shares of the day", async () => {
  const [flat] = await local.db.select().from(propertyShares).where(eq(propertyShares.userId, "beat"));
  await local.db.insert(propertyShares).values({
    ...{ propertyId: flat?.propertyId ?? "", firstDay: "2026-11-01", numerator: 1, denominator: 1, userId: "cora" },
  });
  const costs = (await flowsOf("Hausverwaltung")).map(({ to, sum }) => `${to} ${sum}`);
  expect(costs.sort()).toEqual(["Beat 275.00", "Beat 275.00", "Cora 550.00"]);
});

it("says what it can't count, and leaves out work expenses", async () => {
  const none = {
    withoutPayer: { length: 0 },
    withoutOwner: { length: 0 },
    withoutProperty: { length: 2 },
    withoutNotice: { length: 0 },
  };
  expect(await paidForOthers("anna")).toMatchObject(none);
  await addPayment("2026-11-30", "-999.00", "loan_payment");
  expect(await paidForOthers("anna")).toMatchObject({ ...none, withoutNotice: { length: 1 } });
  await local.db.update(accounts).set({ holderId: null }).where(eq(accounts.lastDigits, "3311"));
  expect(await paidForOthers("anna")).toMatchObject({ flows: { length: 1 }, withoutPayer: { length: 7 } });
  await local.db.update(propertyShares).set({ userId: null }).where(eq(propertyShares.userId, "cora"));
  expect(await paidForOthers("anna")).toMatchObject({ flows: [], withoutOwner: { length: 1 } });

  const [interest] = await local.db.select().from(payments).where(like(payments.text, "%Bergwohnung%"));
  await local.db.insert(companyExpenses).values({ paymentId: interest?.id ?? "" });
  expect(await paidForOthers("anna")).toMatchObject({ withoutOwner: { length: 0 } });
});

it("says nothing about a payment that belongs to no property, and a stranger nothing at all", async () => {
  await local.db
    .update(payeeProperties)
    .set({ propertyId: null })
    .where(eq(payeeProperties.payee, "bergbank beispiel"));
  expect(await paidForOthers("anna")).toMatchObject({ flows: { length: 7 }, withoutNotice: { length: 0 } });
  const nothing = { flows: [], withoutPayer: [], withoutOwner: [], withoutProperty: [], withoutNotice: [] };
  expect(await paidForOthers("nobody")).toEqual(nothing);
});
