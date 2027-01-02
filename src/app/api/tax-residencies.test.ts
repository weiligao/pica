import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { addSampleFigures } from "../../../scripts/sample-figures";
import { DELETE as remove } from "@/app/api/tax-residencies/[id]/route";
import { POST as save } from "@/app/api/tax-residencies/route";
import { sessionUser } from "@/server/auth/session";
import { useDatabase } from "@/server/db/client";
import { accounts, borrowers, documents, payments, propertyValues, statements } from "@/server/db/schema";
import { residenciesFor, taxFiguresOf } from "@/server/taxes";

// The routes with a real database, and the figures for a year. Who is signed in is faked.
vi.mock("@/server/auth/session", () => ({ sessionUser: vi.fn() }));

let local: Awaited<ReturnType<typeof createLocalDb>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  await emptyTables(local.client);
  await addSampleFigures(local.db, await addSampleFamily(local.db));
  vi.mocked(sessionUser).mockResolvedValue({ id: "beat", name: "Beat", isOwner: false });
});

const request = (method: string, body?: unknown) =>
  new Request("https://pica.example/api/x", {
    method,
    headers: { origin: "https://pica.example" },
    body: JSON.stringify(body),
  });
const LIVING = { person: "cora", firstDay: "2026-07-01", country: "CH", canton: "LU", hasOtherHome: false };
const add = async (changes: object = {}) => (await save(request("POST", { ...LIVING, ...changes }), {})).status;
const removeIt = async (id: string) => (await remove(request("DELETE"), { params: Promise.resolve({ id }) })).status;
const PEOPLE = ["anna", "beat", "cora"].map((id) => ({ id, name: id }));
const figuresOf = async (id: string, year = 2026) =>
  (await taxFiguresOf("beat", PEOPLE, year)).find((person) => person.id === id);

describe("a residency", () => {
  it("is saved, replaced for the same day and deleted, by everybody in the family", async () => {
    expect(await add()).toBe(200);
    expect(await add({ country: "DE", canton: null })).toBe(200);
    const [own, ...others] = (await residenciesFor("anna")).get("cora") ?? [];
    expect(others).toEqual([]);
    expect(own).toMatchObject({ firstDay: "2026-07-01", country: "DE", canton: null });
    expect(await removeIt(own?.id ?? "")).toBe(200);
    expect(await removeIt(own?.id ?? "")).toBe(404);
    expect(await removeIt("x")).toBe(404);
  });

  it("is refused for a wrong canton, day or person, and for strangers", async () => {
    for (const wrong of [
      ...[{ canton: null }, { canton: "XX" }, { country: "DE" }, { country: "FR" }],
      ...[{ firstDay: "2999-01-01" }, { firstDay: "1066-01-01" }, { more: 1 }],
    ]) {
      expect(await add(wrong), JSON.stringify(wrong)).toBe(400);
    }
    expect(await add({ person: "nobody" })).toBe(404);
    vi.mocked(sessionUser).mockResolvedValue(null);
    expect(await add()).toBe(401);
  });
});

describe("the figures", () => {
  it("have what each account and debt was on the last day, or when it was last known", async () => {
    const anna = await figuresOf("anna");
    expect(anna?.returns.map(({ country }) => country)).toEqual(["CH"]);
    const [swiss] = anna?.returns ?? [];
    const everyday = swiss?.accounts.find(({ lastDigits }) => lastDigits === "1234");
    expect(everyday?.knownOn).toBe("2026-11-30");
    // The pension fund isn't an account for the return.
    expect(swiss?.accounts.map(({ type }) => type)).not.toContain("pension_fund");
    expect(swiss?.has.retirement).toEqual(["Musterkasse"]);
    // Half of the debt, and of the interest the notice asks for from October to December.
    expect(swiss?.loans.find(({ lastDigits }) => lastDigits === "8888")).toMatchObject({
      ...{ balance: "-250000.00", knownOn: "2026-11-30", interest: "781.25" },
      without: [{ firstDay: "2026-01-01", lastDay: "2026-09-30" }],
    });
    // For no property, so its holder owes all of it.
    expect(swiss?.loans.find(({ lastDigits }) => lastDigits === "8899")?.balance).toBe("-300000.00");
    // As on the depot's last statement, the largest first.
    const depot = swiss?.accounts.find(({ lastDigits }) => lastDigits === "9753");
    expect(depot?.securities[0]).toMatchObject({ isin: "CH0000000015", units: "120", value: "12144.00" });
    expect(everyday?.securities).toEqual([]);
    const before = await figuresOf("anna", 2025);
    expect(before?.returns[0]?.accounts.find(({ lastDigits }) => lastDigits === "1234")).toMatchObject({
      ...{ balance: "11488.20", knownOn: null },
    });
  });

  it("name a debt that can't be divided, as its properties have no value", async () => {
    expect((await figuresOf("anna"))?.undivided).toEqual([]);
    await local.db.delete(borrowers);
    await local.db.delete(propertyValues);
    const anna = await figuresOf("anna");
    expect(anna?.undivided).toEqual([expect.objectContaining({ lastDigits: "8888" })]);
    expect(anna?.returns[0]?.loans.map(({ lastDigits }) => lastDigits)).not.toContain("8888");
  });

  it("list what happened in a depot in the year, with its income before taxes", async () => {
    const [depot, ...others] = (await figuresOf("anna"))?.returns[0]?.depots ?? [];
    expect(others).toEqual([]);
    expect(depot?.lastDigits).toBe("9753");
    expect(depot?.trades.map(({ kind, day }) => [kind, day])).toEqual([
      ...[
        ["buy", "2026-06-15"],
        ["income", "2026-07-10"],
        ["sell", "2026-09-21"],
      ],
      ...[
        ["buy", "2026-10-05"],
        ["fee", "2026-11-30"],
      ],
    ]);
    expect(depot?.gross).toEqual([{ hasSwissTax: true, currency: "CHF", sum: "240.00" }]);
    expect((await figuresOf("anna", 2025))?.returns[0]?.depots).toEqual([]);
  });

  it("list them for Germany too, which taxes what a sale brought", async () => {
    await add({ person: "anna", country: "DE", canton: null });
    const returns = (await figuresOf("anna"))?.returns ?? [];
    expect(returns.map(({ country, depots }) => [country, depots[0]?.trades.length])).toEqual([
      ["CH", 5],
      ["DE", 5],
    ]);
  });

  it("work out a balance in the middle of a statement", async () => {
    const [account] = await local.db.select().from(accounts).where(eq(accounts.lastDigits, "2211"));
    const [document] = await local.db.select().from(documents).limit(1);
    const id = crypto.randomUUID();
    await local.db.insert(statements).values({
      ...{ id, accountId: account?.id ?? "", documentId: document?.id ?? "" },
      ...{ firstDay: "2026-12-15", lastDay: "2027-01-14", opening: "100.00", closing: "165.00" },
    });
    await local.db.insert(payments).values(
      [
        { day: "2026-12-31", amount: "25.00" },
        { day: "2027-01-01", amount: "40.00" },
      ].map((each, position) => ({ statementId: id, position, text: "Zahlung", ...each })),
    );
    const [swiss] = (await figuresOf("anna"))?.returns ?? [];
    expect(swiss?.accounts.find(({ lastDigits }) => lastDigits === "2211")).toMatchObject({
      ...{ balance: "125.00", knownOn: null },
    });
  });

  it("add up what somebody donated in the year", async () => {
    const [mine] = await local.db
      .select({ id: statements.id })
      .from(statements)
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .where(eq(accounts.lastDigits, "1234"))
      .limit(1);
    const added = await local.db
      .insert(payments)
      .values(
        ["2025-12-31", "2026-01-01", "2026-12-31"].map((day, index) => ({
          ...{ statementId: mine?.id ?? "", position: 900 + index, day, amount: "-50.00", text: "Hilfswerk" },
          category: "donations" as const,
        })),
      )
      .returning({ id: payments.id });
    expect(added).toHaveLength(3);
    const paid = (await figuresOf("anna"))?.returns[0]?.paid;
    expect(paid?.find(({ category }) => category === "donations")).toMatchObject({ sum: "-100.00", currency: "CHF" });
  });

  it("add up what somebody earned, without rent", async () => {
    const swiss = (await figuresOf("anna"))?.returns[0];
    expect(swiss?.earned).toEqual([expect.objectContaining({ category: "income", currency: "CHF", sum: "10501.00" })]);
  });

  it("split what was typed in for a year, only for Switzerland", async () => {
    const [swiss, german] = (await figuresOf("beat", 2025))?.returns ?? [];
    expect(swiss?.properties[0]?.typed).toEqual({
      ...{ taxValue: "210000.00", rentalValue: "9300.00", fundBalance: "5625.00" },
    });
    const nothing = { taxValue: null, rentalValue: null, fundBalance: null };
    expect(swiss?.properties[1]?.typed).toEqual(nothing);
    expect(german?.properties[0]?.typed).toEqual(nothing);
  });

  it("split a property by its shares, and add a return for one in the other country", async () => {
    const beat = await figuresOf("beat");
    const [swiss, german] = beat?.returns ?? [];
    expect(swiss?.properties.map(({ name, treatment }) => [name, treatment])).toEqual([
      ["Wohnung am See", null],
      ["Wohnung in den Bergen", "only_rate"],
      ["Parkplatz am See", null],
    ]);
    // Three rents of 2250 and two bills of 550, half each.
    expect(swiss?.properties[0]?.figures).toMatchObject({ rent: "3375.00", costs: "-550.00" });
    expect(german).toMatchObject({ country: "DE", stays: [], isWhole: false, accounts: [], loans: [], paid: [] });
    expect(german?.properties.map(({ name }) => name)).toEqual(["Wohnung in den Bergen"]);
  });

  it("are none while nobody has said where somebody lives, or only from a day on", async () => {
    expect(await figuresOf("cora")).toMatchObject({ returns: [], unknown: { lastDay: "2026-12-31" } });
    await add();
    const cora = await figuresOf("cora");
    expect(cora?.unknown).toEqual({ firstDay: "2026-01-01", lastDay: "2026-06-30" });
    expect(cora?.returns.map(({ country }) => country)).toEqual(["CH", "DE"]);
  });

  it("list the certificates dated from the end of the year on", async () => {
    const names = ["2026-12-31 Musterbank Tax.pdf", "2027-02-10 Beispielbank Tax.pdf", "2026-02-10 Alt Tax.pdf"];
    for (const name of names) {
      const filed = { name, folder: "Taxes", filedName: name, filedFolder: "Taxes" };
      await local.db.insert(documents).values({
        ...{ onedriveId: name, status: "filed", kind: "tax_certificate", ...filed },
      });
    }
    expect((await figuresOf("anna"))?.certificates.map(({ name }) => name)).toEqual(names.slice(0, 2));
  });
});
