import { asc } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { certificate, depot, DOCUMENTS, statement } from "../../../scripts/sample-documents.mjs";
import { POST as upload } from "@/app/api/import/upload/route";
import type { ExpectedPension } from "@/lib/import/pensions";
import type { ValueReading } from "@/lib/import/value";
import type { Scenario } from "@/lib/pensions";
import { accountsFor } from "@/server/accounts";
import { useDatabase } from "@/server/db/client";
import { accounts, documents, expectedPensions, statements, terms, uploads, users } from "@/server/db/schema";
import { expectedPensionsOf, missingOf, statementsOf, termsOf, toCheck } from "@/server/figures";
import { undoImport } from "@/server/import/review";
import { registerTools } from "@/server/import/tools";

// What a pension fund, a life insurance or a Riester contract was worth on a day, from Claude's reading to the database.
// import.test.ts has what every statement shares.

let local: Awaited<ReturnType<typeof createLocalDb>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  vi.stubEnv("IMPORT_KEY_HASH", "ab".repeat(32));
  vi.stubEnv("ACCOUNT_NUMBER_KEY", "made-up-key-for-account-numbers-in-tests");
  await emptyTables(local.client);
  await local.db.insert(users).values({ id: "anna", name: "Anna", isOwner: true, recoveryCodeHash: "x" });
});

type Tool = (input: unknown) => Promise<{ content: { text: string }[] }>;
const tools = new Map<string, Tool>();
registerTools({
  registerTool: (name: string, _options: unknown, tool: Tool) => tools.set(name, tool),
} as unknown as Parameters<typeof registerTools>[0]);

type Reading = Omit<ValueReading, "file">;
const atAge = (age_years: number, pension: string | null, capital: string): ExpectedPension => ({
  ...{ age_years, age_months: 0, is_regular_age: pension !== null && age_years === 65, scenario: "expected" },
  ...{ rate: null, pension, per: "year", capital },
});
const forecast = (scenario: Scenario, rate: string | null, capital: string) => ({
  ...atAge(65, null, capital),
  scenario,
  rate,
});
const FUND: Reading = {
  bank: "Musterkasse",
  account_numbers: ["123.4567"],
  account_last_digits: null,
  account_type: "pension_fund",
  currency: "CHF",
  holder_name: "Anna Muster",
  date: "2027-01-01",
  value: "85000.00",
  surplus: null,
  paid_in: "9600.00",
  allowances: null,
  interest: "1050.00",
  expected_pensions: [atAge(63, "22800", "430000"), atAge(65, "25200", "465000")],
};
const INSURANCE: Reading = {
  ...FUND,
  bank: "Beispielversicherung",
  account_numbers: ["80.808.080"],
  account_type: "life_insurance",
  holder_name: "Beat Muster",
  date: "2026-12-31",
  value: "12300",
  surplus: "200",
  paid_in: "1200",
  interest: null,
  expected_pensions: [
    forecast("high", "3.50", "56000"),
    forecast("guaranteed", null, "38500"),
    forecast("low", "1", "41000"),
    forecast("medium", "2", "46500"),
  ],
};
const RIESTER: Reading = {
  ...FUND,
  bank: "Beispielbank",
  account_numbers: ["77 1234 5678"],
  account_type: "pension",
  currency: "EUR",
  date: "2026-12-31",
  value: "20500.00",
  paid_in: "1925.00",
  allowances: "175.00",
  interest: "-310.45",
  expected_pensions: [atAge(67, null, "41000.00")],
};

async function bring(id: string, reading: object, document: Buffer, tool = "submit_value") {
  const input = { file: { id: `file:///drive/${id}`, name: `${id}.pdf` }, ...reading };
  const answer = JSON.parse(
    (await tools.get(tool)?.({ run: "import", ...(input as object) }))?.content[0]?.text ?? "null",
  );
  if (answer.status !== "upload") {
    return answer;
  }
  const request = new Request("https://pica.example/api/import/upload", {
    method: "POST",
    headers: { authorization: `Bearer ${answer.ticket}` },
    body: new Uint8Array(document),
  });
  return (await upload(request)).json();
}
const questions = async () => (await toCheck("anna")).questions;
const kinds = async () => (await questions()).map(({ kind }) => kind).sort();
const only = async () => (await accountsFor("anna"))[0]?.id ?? "";

describe("a pension fund's certificate", () => {
  it("says what the account is worth and the pension it expects, and somebody is asked", async () => {
    expect(await bring("fund", FUND, DOCUMENTS["pension-fund.pdf"])).toEqual({
      status: "filed",
      name: "2027-01-01 Musterkasse Pension fund 4567 CHF Pension certificate.pdf",
      folder: "Banks/Musterkasse/Pension fund 4567 CHF/2027",
    });
    expect(await accountsFor("anna")).toMatchObject([
      { type: "pension_fund", balance: "85000.00", balanceDay: "2027-01-01" },
    ]);
    const [stored] = await statementsOf("anna", await only());
    expect(stored).toMatchObject({ kind: "value", firstDay: "2027-01-01" });
    expect(await termsOf("anna", stored?.id ?? "")).toEqual({
      paidIn: "9600.00",
      allowances: null,
      interest: "1050.00",
      surplus: null,
    });
    expect(await expectedPensionsOf("anna", await only())).toMatchObject([
      {
        day: "2027-01-01",
        ageMonths: 756,
        isRegularAge: false,
        pension: "22800.00",
        per: "year",
        capital: "430000.00",
      },
      { ageMonths: 780, isRegularAge: true, pension: "25200.00" },
    ]);
    expect(await expectedPensionsOf("nobody", await only())).toEqual([]);
    expect(await termsOf("nobody", stored?.id ?? "")).toBeNull();
    expect(await kinds()).toEqual(["new_account", "unproven"]);
    expect((await questions()).map(({ statementKind }) => statementKind)).toEqual(["value", "value"]);
  });

  it("gets its place again, and is gone with all it says after an undo", async () => {
    const filed = await bring("fund", FUND, DOCUMENTS["pension-fund.pdf"]);
    expect(await bring("fund", FUND, DOCUMENTS["pension-fund.pdf"])).toEqual(filed);
    const [document] = await local.db.select({ id: documents.id }).from(documents);
    expect(await undoImport("anna", document?.id ?? "")).toBe(true);
    expect([await local.db.$count(terms), await local.db.$count(expectedPensions)]).toEqual([0, 0]);
    expect(await accountsFor("anna")).toMatchObject([{ balance: null }]);
  });

  it.each<[string, Partial<Reading>, RegExp]>([
    ["the value", { value: "85000" }, /^1 of the figures/],
    ["what was paid in", { paid_in: "9700.00" }, /^1 of the figures/],
    ["an expected pension and its age", { expected_pensions: [atAge(64, "24000", "465000")] }, /^2 of the figures/],
    ["the number", { account_numbers: ["123.4568"] }, /account number/],
    ["the name, without a number", { account_numbers: [], holder_name: "Beat Muster" }, /holder's name/],
  ])("is read again if the document doesn't print %s", async (_what, values, problem) => {
    expect(await bring("fund", { ...FUND, ...values }, DOCUMENTS["pension-fund.pdf"])).toEqual({
      status: "read_again",
      problems: [expect.stringMatching(problem)],
    });
    expect(await local.db.$count(statements)).toBe(0);
  });

  it("gets no ticket with the person's AHV number", async () => {
    const reading = { ...FUND, account_numbers: ["756.0000.0000.00"] };
    expect(await bring("fund", reading, DOCUMENTS["pension-fund.pdf"])).toMatchObject({ status: "read_again" });
    expect(await local.db.$count(uploads)).toBe(0);
  });
});

describe("the next certificate", () => {
  const ofDay = (date: string, value: string, age = 65): [Reading, Buffer] => [
    { ...FUND, date, value, paid_in: null, interest: null, expected_pensions: [atAge(age, null, "500000")] },
    certificate({
      day: date,
      rows: [
        ["Austrittsleistung", value],
        [`Capital at ${age}`, "500000"],
      ],
    }),
  ];
  beforeEach(() => bring("fund", FUND, DOCUMENTS["pension-fund.pdf"]));

  it("goes to the same account, and the latest expected pensions are shown", async () => {
    await bring("before", ...ofDay("2026-01-01", "74000.00", 66));
    expect(await local.db.$count(accounts)).toBe(1);
    expect(await accountsFor("anna")).toMatchObject([{ balance: "85000.00" }]);
    const shown = await expectedPensionsOf("anna", await only());
    expect(shown.map(({ ageMonths }) => ageMonths)).toEqual([756, 780]);
    const older = (await statementsOf("anna", await only()))[1]?.id;
    expect(await expectedPensionsOf("anna", await only(), older)).toMatchObject([{ ageMonths: 792, pension: null }]);
  });

  it("counts a day once, and waits if the value is another", async () => {
    expect(await bring("again", ...ofDay("2027-01-01", "85000.00"))).toMatchObject({ status: "duplicate" });
    expect(await bring("other", ...ofDay("2027-01-01", "86000.00"))).toMatchObject({ status: "pending" });
  });

  it("asks one question, also if the value changed a lot", async () => {
    await bring("before", ...ofDay("2026-01-01", "20000.00"));
    expect(await kinds()).toEqual(["new_account", "unproven", "unproven"]);
    await bring("between", ...ofDay("2026-07-01", "60000.00"));
    expect(await kinds()).toEqual(["new_account", "unproven", "unproven", "unusual"]);
  });

  it("is expected once a year", async () => {
    expect((await missingOf("anna", await only(), "2028-01-01")).missing).toEqual([]);
    expect((await missingOf("anna", await only(), "2028-02-15")).missing).toHaveLength(1);
  });
});

describe("without any number", () => {
  const document = (owner: string, day = "01.01.2027") =>
    certificate({ owner, day, rows: [["Austrittsleistung", "85'000.00"]] });
  const byName = (holder_name: string, date = "2027-01-01"): Reading => ({
    ...FUND,
    ...{ account_numbers: [], holder_name, date, paid_in: null, interest: null, expected_pensions: [] },
  });

  it("an account is recognized by its fund and holder, and two people have one each", async () => {
    expect(await bring("anna", byName("Anna Muster"), document("Anna Muster"))).toMatchObject({
      folder: "Banks/Musterkasse/Pension fund CHF/2027",
    });
    await bring("anna-before", byName("Muster Anna", "2026-01-01"), document("Muster Anna", "01.01.2026"));
    expect(await local.db.$count(accounts)).toBe(1);
    expect(await bring("beat", byName("Beat Muster"), document("Beat Muster"))).toMatchObject({
      folder: "Banks/Musterkasse/Pension fund 2 CHF/2027",
    });
    const all = await local.db.select({ digits: accounts.lastDigits }).from(accounts).orderBy(asc(accounts.createdAt));
    expect(all).toEqual([{ digits: "" }, { digits: "" }]);
  });
});

describe("a life insurance", () => {
  it("is worth its surrender value with the surplus, never the insured sum", async () => {
    expect(await bring("life", INSURANCE, DOCUMENTS["life-insurance.pdf"])).toMatchObject({
      name: "2026-12-31 Beispielversicherung Life insurance 8080 CHF Insurance statement.pdf",
    });
    expect(await accountsFor("anna")).toMatchObject([{ type: "life_insurance", balance: "12500.00" }]);
    const [stored] = await statementsOf("anna", await only());
    expect(await termsOf("anna", stored?.id ?? "")).toMatchObject({ surplus: "200.00" });
  });

  it("keeps each of its forecasts, the most cautious first", async () => {
    await bring("life", INSURANCE, DOCUMENTS["life-insurance.pdf"]);
    expect(await expectedPensionsOf("anna", await only())).toMatchObject([
      { scenario: "guaranteed", rate: null, capital: "38500.00" },
      { scenario: "low", rate: "1", capital: "41000.00" },
      { scenario: "medium", rate: "2", capital: "46500.00" },
      { scenario: "high", rate: "3.50", capital: "56000.00" },
    ]);
  });

  it("is read again if a rate isn't printed like this", async () => {
    const reading = { ...INSURANCE, expected_pensions: [forecast("high", "4.50", "56000")] };
    expect(await bring("life", reading, DOCUMENTS["life-insurance.pdf"])).toMatchObject({ status: "read_again" });
  });

  it("in funds is proven like a depot", async () => {
    const reading = {
      ...{ bank: "Musterbank", account_numbers: ["80.808.080"], account_last_digits: null, currency: "CHF" },
      ...{ account_type: "life_insurance", holder_name: null, date: "2026-11-30", total: "1000.00" },
      positions: [
        {
          ...{ name: "Musterfonds", isin: "CH0000000015", class: "shares", units: "10", price: "100.00" },
          ...{ currency: "CHF", price_in_percent: false, exchange_rate: null, value: "1000.00" },
          ...{ accrued_interest: null, purchase_price: null, cash_account_number: null },
        },
      ],
    };
    const document = depot({
      number: "80.808.080",
      positions: [["Musterfonds", "CH0000000015", "10", "CHF 100.00", "", "1'000.00"]],
      total: "1'000.00",
    });
    expect(await bring("funds", reading, document, "submit_holdings")).toMatchObject({ status: "filed" });
    expect(await kinds()).toEqual(["new_account"]);
  });
});

it("a Riester contract keeps its allowances, and the capital it expects", async () => {
  expect(await bring("riester", RIESTER, DOCUMENTS["riester.pdf"])).toMatchObject({
    name: "2026-12-31 Beispielbank Pension account 5678 EUR Pension certificate.pdf",
  });
  const [stored] = await statementsOf("anna", await only());
  expect(await termsOf("anna", stored?.id ?? "")).toEqual({
    paidIn: "1925.00",
    allowances: "175.00",
    interest: "-310.45",
    surplus: null,
  });
  expect(await expectedPensionsOf("anna", await only())).toMatchObject([
    { pension: null, per: null, capital: "41000.00" },
  ]);
});

it("a pension fund with everything between two balances is proven like any statement, and keeps its pensions", async () => {
  const reading = {
    ...{ bank: "Musterkasse", account_numbers: ["123.4567"], account_last_digits: null, currency: "CHF" },
    ...{ account_type: "pension_fund", holder_name: "Anna Muster", total_before_rounding: null },
    ...{ period_start: "2026-01-01", period_end: "2026-12-31" },
    ...{ opening_balance: "74350.00", closing_balance: "85000.00" },
    payments: [
      { date: "2026-12-31", amount: "9600.00", text: "Contributions", payee: null, category: "pension_saving" },
      { date: "2026-12-31", amount: "1050.00", text: "Interest, pension at 65", payee: null, category: null },
    ],
    expected_pensions: [{ ...atAge(65, "25200.00", "0"), capital: null }],
  };
  const document = (pension: string) =>
    statement({
      number: "123.4567",
      period: "2026-01-01 to 2026-12-31",
      opening: "74'350.00",
      payments: [
        ["2026-12-31", "Contributions", "9'600.00"],
        ["2026-12-31", "Interest, pension at 65", "1'050.00"],
        ["", "Pension a year", pension],
      ],
      closing: "85'000.00",
    });
  expect(await bring("a", reading, document("25'300.00"), "submit_reading")).toMatchObject({ status: "read_again" });
  expect(await bring("a", reading, document("25'200.00"), "submit_reading")).toMatchObject({ status: "filed" });
  expect(await kinds()).toEqual(["new_account"]);
  expect(await expectedPensionsOf("anna", await only())).toMatchObject([{ ageMonths: 780, pension: "25200.00" }]);
});
