import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { PATCH as assign } from "@/app/api/payments/[id]/property/route";
import { DELETE as removeYear, POST as setYear } from "@/app/api/properties/[id]/years/route";
import type { Category } from "@/lib/categories";
import { propertiesFor } from "@/server/accounts";
import { sessionUser } from "@/server/auth/session";
import { useDatabase } from "@/server/db/client";
import {
  accounts,
  companyExpenses,
  documents,
  exchangeRates,
  mortgageProperties,
  payments,
  properties,
  propertyShares,
  propertyValues,
  statements,
  terms,
} from "@/server/db/schema";
import { statementWithPayments } from "@/server/figures";
import { yearsOf } from "@/server/properties";
import { rentOf, unassignedPayments } from "@/server/property-payments";

// The routes with a real database, and what comes of them. Who is signed in is faked.
vi.mock("@/server/auth/session", () => ({ sessionUser: vi.fn() }));

let local: Awaited<ReturnType<typeof createLocalDb>>;
let family: Awaited<ReturnType<typeof addSampleFamily>>;
let flat: string;
let garage: string;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  await emptyTables(local.client);
  family = await addSampleFamily(local.db);
  // Properties are listed by age: made in the same millisecond, their random IDs would decide.
  flat = await addProperty("Wohnung", { createdAt: new Date("2020-01-01") });
  garage = await addProperty("Parkplatz", { createdAt: new Date("2020-01-02") });
});

async function addProperty(name: string, more: { currency?: string; createdAt?: Date } = {}) {
  const id = crypto.randomUUID();
  await local.db.insert(properties).values({ id, name, kind: "flat", country: "CH", currency: "CHF", ...more });
  const share = { propertyId: id, firstDay: "2020-01-01", userId: "anna", numerator: 1, denominator: 1 };
  await local.db.insert(propertyShares).values(share);
  return id;
}
async function addStatement(
  accountId: string,
  [firstDay, lastDay]: [string, string],
  kind: "movements" | "loan" = "movements",
) {
  const id = crypto.randomUUID();
  await local.db.insert(documents).values({ id, onedriveId: id, name: "a.pdf", folder: "x", status: "filed" });
  const balances = { opening: kind === "movements" ? "0.00" : null, closing: "0.00" };
  await local.db.insert(statements).values({ id, accountId, documentId: id, kind, firstDay, lastDay, ...balances });
  return id;
}
type Paid = [day: string, amount: string, payee: string | null, category: Category | null];
/** With the payments' IDs. */
async function addPayments(paid: Paid[], accountId = family.everyday) {
  const statementId = await addStatement(accountId, ["2025-12-01", "2026-11-30"]);
  const rows = paid.map(([day, amount, payee, category], position) => ({
    ...{ id: crypto.randomUUID(), statementId, position, day, amount, payee, category, text: payee ?? "x" },
  }));
  await local.db.insert(payments).values(rows);
  return { statementId, ids: rows.map(({ id }) => id) };
}
async function addMortgage(propertyIds: string[], interest?: [string, string, string]) {
  const [bank] = await local.db.query.banks.findMany();
  const id = crypto.randomUUID();
  const account = { id, bankId: bank?.id ?? "", lastDigits: "8888", currency: "CHF", fileLabel: id };
  await local.db.insert(accounts).values({ ...account, type: "mortgage" });
  await local.db.insert(mortgageProperties).values(propertyIds.map((propertyId) => ({ accountId: id, propertyId })));
  if (interest) {
    const [interestFrom, interestTo, amount] = interest;
    const statementId = await addStatement(id, [interestTo, interestTo], "loan");
    await local.db.insert(terms).values({ statementId, interest: amount, interestFrom, interestTo });
  }
  return id;
}

const whole = (propertyId: string) => ({ propertyId, weight: "1.00" });

type Route = (request: Request, context: { params: Promise<{ id: string }> }) => Promise<Response>;
async function call(route: Route, id: string, body: unknown, as: string | null = "beat", origin?: string) {
  vi.mocked(sessionUser).mockResolvedValue(as === null ? null : { id: as, name: as, isOwner: as === "anna" });
  const request = new Request("https://pica.example/api/x", {
    method: "POST",
    headers: { origin: origin ?? "https://pica.example" },
    body: JSON.stringify(body),
  });
  return (await route(request, { params: Promise.resolve({ id }) })).status;
}
const rent = async (id = flat) => {
  const all = await propertiesFor("anna");
  const property = all.find((each) => each.id === id);
  return property ? rentOf("anna", property, all) : null;
};

describe("a payment's property", () => {
  const of = async (statementId: string) =>
    (await statementWithPayments("anna", statementId))?.payments.map(
      ({ properties: [first] }) => first?.propertyId ?? null,
    );

  it("is chosen for the payee, or for one payment alone, which counts most", async () => {
    const { statementId, ids } = await addPayments([
      ["2026-01-01", "2000.00", "Petra", "rental_income"],
      ["2026-02-01", "2000.00", "PETRA", "rental_income"],
      ["2026-02-02", "-10.00", null, null],
    ]);
    const [first = "", second = "", third = ""] = ids;
    expect(await call(assign, first, { parts: [whole(flat)], isForPayee: true })).toBe(200);
    expect(await of(statementId)).toEqual([flat, flat, null]);
    expect(await call(assign, second, { parts: [whole(garage)], isForPayee: false })).toBe(200);
    expect(await call(assign, third, { parts: [whole(garage)], isForPayee: false })).toBe(200);
    expect(await of(statementId)).toEqual([flat, garage, garage]);
    expect(await call(assign, second, { parts: [], isForPayee: false })).toBe(200);
    expect(await of(statementId)).toEqual([flat, null, garage]);
    // For the payee again, which ends the choice for that one alone.
    expect(await call(assign, second, { parts: [whole(garage)], isForPayee: true })).toBe(200);
    expect(await of(statementId)).toEqual([garage, garage, garage]);
    await local.db.delete(properties).where(eq(properties.id, garage));
    expect(await of(statementId)).toEqual([null, null, null]);
  });

  it("can be several, divided by their weights to the cent, and the rest takes what a deleted one had", async () => {
    const { statementId, ids } = await addPayments([
      ["2026-10-01", "2400.00", "Petra", "rental_income"],
      ["2026-11-01", "100.01", "Petra", "rental_income"],
    ]);
    const parts = [
      { propertyId: flat, weight: "2250.00" },
      { propertyId: garage, weight: "150.00" },
    ];
    expect(await call(assign, ids[0] ?? "", { parts, isForPayee: true })).toBe(200);
    const amounts = async () =>
      (await statementWithPayments("anna", statementId))?.payments.map((payment) =>
        payment.properties.map(({ amount }) => amount),
      );
    expect(await amounts()).toEqual([
      ["2250.00", "150.00"],
      ["93.75", "6.26"],
    ]);
    expect((await rent(garage))?.figures).toMatchObject({ rent: "156.26" });
    expect((await rent(garage))?.payments[0]).toMatchObject({ amount: "6.26", whole: "100.01" });
    await local.db.delete(properties).where(eq(properties.id, flat));
    expect(await amounts()).toEqual([["2400.00"], ["100.01"]]);
  });

  it("is refused for anything that doesn't exist, strangers and other sites", async () => {
    const { ids } = await addPayments([["2026-01-01", "-1.00", null, null]]);
    const [id = ""] = ids;
    const body = { parts: [whole(flat)], isForPayee: false };
    expect(await call(assign, id, { ...body, isForPayee: true })).toBe(404);
    expect(await call(assign, id, { ...body, parts: [whole(crypto.randomUUID())] })).toBe(404);
    expect(await call(assign, crypto.randomUUID(), body)).toBe(404);
    expect(await call(assign, "x", body)).toBe(404);
    for (const parts of [
      [whole("x")],
      [whole(flat), whole(flat)],
      [{ propertyId: flat, weight: "0.00" }],
      [{ propertyId: flat, weight: "1" }],
      null,
    ]) {
      expect(await call(assign, id, { parts, isForPayee: false })).toBe(400);
    }
    expect(await call(assign, id, body, null)).toBe(401);
    expect(await call(assign, id, body, "anna", "https://evil.example")).toBe(403);
  });

  it("is asked for once per payee, for rent and upkeep nobody decided about", async () => {
    const { ids } = await addPayments([
      ["2026-01-01", "2000.00", "Petra", "rental_income"],
      ["2026-02-01", "2100.00", "petra", "rental_income"],
      ["2026-02-02", "-10.00", null, "property_upkeep"],
      ["2026-02-03", "-20.00", "Laden", "groceries"],
      ["2026-02-04", "-30.00", "Firma", "property_upkeep"],
    ]);
    await local.db.insert(companyExpenses).values({ paymentId: ids[4] ?? "" });
    const open = async () => (await unassignedPayments("beat")).map(({ id, count }) => [id, count]);
    expect(await open()).toEqual([
      [ids[2], 1],
      [ids[1], 2],
    ]);
    await call(assign, ids[1] ?? "", { parts: [whole(flat)], isForPayee: true });
    await call(assign, ids[2] ?? "", { parts: [], isForPayee: false });
    expect(await open()).toEqual([]);
  });
});

describe("what is left of the rent", () => {
  it("is unknown without a payment", async () => {
    expect(await rent()).toBeNull();
  });

  it("is rent less costs and interest, without repayments, work expenses and older payments", async () => {
    const { ids } = await addPayments([
      ["2025-11-30", "2000.00", "P", "rental_income"],
      ["2025-12-01", "2000.00", "P", "rental_income"],
      ["2026-11-01", "2000.00", "P", "rental_income"],
      ["2026-11-02", "-300.00", "P", "property_upkeep"],
      ["2026-11-03", "50.00", "P", "insurance"],
      ["2026-11-04", "-4000.00", "P", "loan_payment"],
      ["2026-11-05", "-70.00", "P", "travel"],
      ["2026-11-06", "6000.00", "P", null],
    ]);
    await local.db.insert(companyExpenses).values({ paymentId: ids[6] ?? "" });
    await call(assign, ids[0] ?? "", { parts: [whole(flat)], isForPayee: true });
    await addMortgage([flat], ["2025-12-01", "2026-11-30", "1200.00"]);
    const found = await rent();
    expect(found).toMatchObject({
      year: { firstDay: "2025-12-01", lastDay: "2026-11-30" },
      figures: { rent: "4000.00", costs: "-250.00", interest: "-1200.00", left: "2550.00" },
      accountsWithout: [],
      accountsNoted: [],
      mortgagesWithout: [],
      mortgagesUnknown: [],
    });
    expect(found?.payments.map(({ part }) => part)).toEqual(["unclear", "cost", "cost", "rent", "rent"]);
    expect(await rent(garage)).toBeNull();
  });

  it("divides interest like the debt, and says what is missing", async () => {
    const { ids } = await addPayments([["2026-11-01", "100.00", "P", "rental_income"]]);
    await call(assign, ids[0] ?? "", { parts: [whole(garage)], isForPayee: true });
    await addMortgage([flat, garage], ["2026-09-01", "2026-11-30", "1000.00"]);
    const value = (propertyId: string, amount: string) =>
      local.db.insert(propertyValues).values({ propertyId, day: "2026-01-01", value: amount, source: "estimate" });
    await value(flat, "900000.00");
    expect(await rent(garage)).toMatchObject({
      figures: { interest: "0.00", left: "100.00" },
      mortgagesWithout: [],
      mortgagesUnknown: [{ lastDigits: "8888" }],
    });
    await value(garage, "100000.00");
    expect(await rent(garage)).toMatchObject({
      figures: { interest: "-100.00", left: "0.00" },
      mortgagesWithout: [{ without: [{ firstDay: "2025-12-01", lastDay: "2026-08-31" }] }],
      mortgagesUnknown: [],
    });
  });

  it("is in the property's currency, and unknown without a rate", async () => {
    const abroad = await addProperty("Ferien", { currency: "EUR" });
    const { ids } = await addPayments([["2026-11-10", "95.00", "P", "rental_income"]]);
    await call(assign, ids[0] ?? "", { parts: [whole(abroad)], isForPayee: true });
    expect((await rent(abroad))?.figures).toBeNull();
    await local.db.insert(exchangeRates).values({ day: "2026-11-09", currency: "CHF", perEuro: "0.95" });
    expect((await rent(abroad))?.figures).toEqual({
      ...{ rent: "100.00", costs: "0.00", interest: null, left: "100.00" },
    });
  });
});

describe("a manager's yearly statement", () => {
  const figures = {
    year: 2025,
    additionalCosts: "4000.00",
    fundPaid: null,
    fundBalance: "0.00",
    taxValue: null,
    rentalValue: null,
  };
  it("replaces the same year and is deleted", async () => {
    expect(await call(setYear, flat, { ...figures, year: 2024 })).toBe(200);
    expect(await call(setYear, flat, { ...figures, additionalCosts: "1.00" })).toBe(200);
    expect(await call(setYear, flat, figures)).toBe(200);
    expect(await yearsOf("anna", flat)).toEqual([figures, { ...figures, year: 2024 }]);
    expect(await call(removeYear, flat, { year: 2024 })).toBe(200);
    expect(await call(removeYear, flat, { year: 2024 })).toBe(404);
    const taxes = { ...figures, additionalCosts: null, fundBalance: null, rentalValue: "18600.00" };
    expect(await call(setYear, flat, { ...taxes, year: 2023 })).toBe(200);
    expect(await call(removeYear, flat, { year: 2023 })).toBe(200);
    expect(await yearsOf("anna", flat)).toEqual([figures]);
  });
  it("needs an amount, a year that has begun and a property", async () => {
    for (const wrong of [
      { additionalCosts: null, fundBalance: null },
      { additionalCosts: "-1.00" },
      { year: 2999 },
      { year: 1900 },
      { more: 1 },
    ]) {
      expect(await call(setYear, flat, { ...figures, ...wrong })).toBe(400);
    }
    expect(await call(removeYear, flat, {})).toBe(400);
    expect(await call(setYear, crypto.randomUUID(), figures)).toBe(404);
    expect(await call(setYear, flat, figures, null)).toBe(401);
  });
});
