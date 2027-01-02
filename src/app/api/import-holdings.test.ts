import { asc } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { depot, DOCUMENTS, PILLAR_3A, statement } from "../../../scripts/sample-documents.mjs";
import { POST as upload } from "@/app/api/import/upload/route";
import type { HoldingsReading } from "@/lib/import/holdings";
import { accountsFor } from "@/server/accounts";
import { useDatabase } from "@/server/db/client";
import { accounts, documents, exchangeRates, flags, holdings, statements, uploads, users } from "@/server/db/schema";
import { holdingsOf, missingOf, toCheck } from "@/server/figures";
import { registerTools } from "@/server/import/tools";
import { undoImport } from "@/server/import/review";
import { findPayments } from "@/server/payments";

// What an account held on a day, from Claude's reading to the database. import.test.ts has what every statement shares.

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

type Reading = Omit<HoldingsReading, "file">;
const position = (values: Partial<Reading["positions"][number]>): Reading["positions"][number] => ({
  name: "Fund",
  isin: null,
  class: "shares",
  units: null,
  price: null,
  currency: "CHF",
  price_in_percent: false,
  exchange_rate: null,
  value: "0.00",
  accrued_interest: null,
  purchase_price: null,
  cash_account_number: null,
  ...values,
});
const DOLLARS = { currency: "USD", exchange_rate: "0.76" };
const CASH = position({ name: "Cash USD", class: "cash", units: "626.45", ...DOLLARS, value: "476.10" });
const DEPOT: Reading = {
  bank: "Musterbank",
  account_numbers: ["CH00 0000 0000 0000 0777 7"],
  account_last_digits: null,
  account_type: "securities",
  currency: "CHF",
  holder_name: "Anna Muster",
  date: "2026-11-30",
  total: "18500.00",
  positions: [
    position({ name: "Musterfonds Welt", isin: "CH0000000015", units: "120", price: "101.20", value: "12144.00" }),
    position({
      name: "Sample ETF America",
      isin: "IE00SAMPLE04",
      units: "15.5",
      price: "80.00",
      ...DOLLARS,
      value: "942.40",
    }),
    position({
      name: "1.5% Musterstadt 2031",
      isin: "CH0000000023",
      class: "bonds",
      units: "5000",
      price: "98.50",
      price_in_percent: true,
      value: "4925.00",
      accrued_interest: "12.50",
    }),
    CASH,
  ],
};
const IN_3A: Reading = {
  ...DEPOT,
  account_numbers: [PILLAR_3A.number],
  account_type: "pension",
  total: "10100.00",
  positions: [
    position({
      name: "Beispielfonds Aktien",
      isin: "CH0000000031",
      units: "45.123",
      price: "200.50",
      value: "9047.16",
    }),
    position({ isin: "CH0000000049", class: "real_estate", units: "10.500", price: "100.10", value: "1051.05" }),
    position({ name: "Cash", class: "cash", units: "1.79", value: "1.79" }),
  ],
};

async function bring(id: string, reading: object, document: Buffer, tool = "submit_holdings") {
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
const kinds = async () => (await toCheck("anna")).questions.map(({ kind }) => kind).sort();
const reasons = async () =>
  (await local.db.select({ reason: documents.reason }).from(documents)).flatMap(({ reason }) => reason ?? []);

describe("a depot statement", () => {
  it("is stored with its positions, and its total is what the account is worth", async () => {
    expect(await bring("depot", DEPOT, DOCUMENTS["depot.pdf"])).toEqual({
      status: "filed",
      name: "2026-11-30 Musterbank Securities account 7777 CHF Portfolio statement.pdf",
      folder: "Banks/Musterbank/Securities account 7777 CHF/2026",
    });
    expect(await accountsFor("anna")).toMatchObject([
      { type: "securities", balance: "18500.00", balanceDay: "2026-11-30" },
    ]);
    const [stored] = await local.db.select().from(statements);
    expect(stored).toMatchObject({ kind: "holdings", firstDay: "2026-11-30", lastDay: "2026-11-30", opening: null });
    const held = await holdingsOf("anna", stored?.id ?? "");
    expect(held.map(({ value }) => value)).toEqual(["12144.00", "4937.50", "942.40", "476.10"]);
    expect(held[1]).toMatchObject({ class: "bonds", units: "5000", price: "98.50", accruedInterest: "12.50" });
    expect(await holdingsOf("nobody", stored?.id ?? "")).toEqual([]);
    expect(await kinds()).toEqual(["new_account"]);
  });

  it("gets its place again, and is gone with all its positions after an undo", async () => {
    const filed = await bring("depot", DEPOT, DOCUMENTS["depot.pdf"]);
    expect(await bring("depot", DEPOT, DOCUMENTS["depot.pdf"])).toEqual(filed);
    const [document] = await local.db.select({ id: documents.id }).from(documents);
    expect(await undoImport("anna", document?.id ?? "")).toBe(true);
    expect(await local.db.$count(holdings)).toBe(0);
    expect(await accountsFor("anna")).toMatchObject([{ balance: null }]);
    expect(await bring("depot", DEPOT, DOCUMENTS["depot.pdf"])).toEqual(filed);
  });

  it.each([
    ["a price", 0, { units: "1200", price: "10.12" }, 2],
    ["a figure with other decimals", 1, { units: "15.50" }, 1],
    ["an ISIN", 0, { isin: "CH0000000049" }, 1],
    ["a purchase price", 0, { purchase_price: "77.25" }, 1],
    ["a cash account", 3, { cash_account_number: "CH00 0000 0000 0000 0123 4" }, 1],
  ])("is read again if the document doesn't print %s", async (_what, at, values, count) => {
    const positions = DEPOT.positions.map((each, i) => (i === at ? { ...each, ...values } : each));
    expect(await bring("depot", { ...DEPOT, positions }, DOCUMENTS["depot.pdf"])).toEqual({
      status: "read_again",
      problems: [expect.stringMatching(new RegExp(`^${count} of the figures`))],
    });
    expect(await local.db.$count(statements)).toBe(0);
  });

  it("gets no ticket if it doesn't add up", async () => {
    expect(await bring("depot", { ...DEPOT, total: "18600.00" }, DOCUMENTS["depot.pdf"])).toMatchObject({
      status: "read_again",
    });
    expect(await local.db.$count(uploads)).toBe(0);
  });

  it("leaves out cash that has an account of its own, and keeps only that one's last digits", async () => {
    const own = "CH00 0000 0000 0000 0123 4";
    const positions = [...DEPOT.positions.slice(0, 3), { ...CASH, cash_account_number: own }];
    const rows = [
      ["Musterfonds Welt", "CH0000000015", "120", "CHF 101.20", "", "12'144.00"],
      ["Sample ETF America", "IE00SAMPLE04", "15.5", "USD 80.00", "0.76", "942.40"],
      ["1.5% Musterstadt 2031", "CH0000000023", "5'000", "98.50%", "12.50", "4'925.00"],
      [`Cash USD ${own}`, "", "626.45", "", "0.76", "476.10"],
    ];
    await bring("depot", { ...DEPOT, positions }, depot({ positions: rows }));
    expect(await accountsFor("anna")).toMatchObject([{ balance: "18023.90" }]);
    const stored = await local.db
      .select({ ownAccount: holdings.ownAccount })
      .from(holdings)
      .orderBy(asc(holdings.position));
    expect(stored.map(({ ownAccount }) => ownAccount)).toEqual([null, null, null, "1234"]);
  });

  it("is converted with the day's stored rate if it prints none, and somebody is asked", async () => {
    await local.db.insert(exchangeRates).values([
      { day: "2026-11-27", currency: "CHF", perEuro: "0.95" },
      { day: "2026-11-27", currency: "USD", perEuro: "1.25" },
    ]);
    const positions = DEPOT.positions.map((each) => ({ ...each, exchange_rate: null }));
    await bring("depot", { ...DEPOT, positions }, DOCUMENTS["depot.pdf"]);
    expect(await kinds()).toEqual(["converted", "new_account"]);
  });

  it("is asked about if its day isn't printed", async () => {
    await bring("depot", { ...DEPOT, date: "2026-10-15" }, DOCUMENTS["depot.pdf"]);
    expect(await kinds()).toEqual(["new_account", "unproven"]);
  });
});

describe("the next statement of a depot", () => {
  const cash = (date: string, total: string): [Reading, Buffer] => [
    { ...DEPOT, date, total, positions: [position({ class: "cash", units: total, value: total })] },
    depot({ day: date, positions: [["Cash", "", total, "", "", total]], total }),
  ];
  beforeEach(() => bring("depot", DEPOT, DOCUMENTS["depot.pdf"]));

  it("goes to the same account, and a large change is asked about", async () => {
    await bring("december", ...cash("2026-12-31", "18000.00"));
    expect(await kinds()).toEqual(["new_account"]);
    await bring("october", ...cash("2026-10-31", "500.00"));
    expect(await kinds()).toEqual(["new_account"]);
    await bring("december-later", ...cash("2026-12-30", "900.00"));
    expect(await kinds()).toEqual(["new_account", "unusual"]);
    expect(await accountsFor("anna")).toMatchObject([{ balance: "18000.00" }]);
  });

  it("counts a day once, and waits if the value is another", async () => {
    expect(await bring("again", ...cash("2026-11-30", "18500.00"))).toMatchObject({ status: "duplicate" });
    expect(await bring("other", ...cash("2026-11-30", "18400.00"))).toMatchObject({ status: "pending" });
    expect(await reasons()).toEqual(["same_period_differs"]);
    expect(await local.db.$count(statements)).toBe(1);
  });

  it("has no month in the payments chart", async () => {
    expect((await findPayments("anna")).sums?.months).toEqual([]);
  });

  it("is missed once a year without a pattern", async () => {
    const [account] = await local.db.select({ id: accounts.id }).from(accounts);
    expect((await missingOf("anna", account?.id ?? "", "2027-11-30")).missing).toEqual([]);
    expect((await missingOf("anna", account?.id ?? "", "2027-12-31")).missing).toMatchObject([
      { firstDay: "2026-12-01", lastDay: "2027-11-30" },
    ]);
  });
});

describe("a Säule 3a in funds", () => {
  const payments = (closing: string) => ({
    ...{ bank: "Musterbank", account_numbers: [PILLAR_3A.number], account_last_digits: null, account_type: "pension" },
    ...{ currency: "CHF", holder_name: null, period_start: "2026-11-01", period_end: "2026-11-30" },
    ...{ opening_balance: closing, total_before_rounding: null, closing_balance: closing, payments: [] },
  });
  const printed = (amount: string) =>
    statement({ number: PILLAR_3A.number, opening: amount, closing: amount, payments: [] });

  it("is a pension account, proven like a depot", async () => {
    expect(await bring("3a", IN_3A, DOCUMENTS["pillar-3a.pdf"])).toMatchObject({
      name: "2026-11-30 Musterbank Pension account 6666 CHF Portfolio statement.pdf",
    });
    expect(await accountsFor("anna")).toMatchObject([{ type: "pension", balance: "10100.00" }]);
    expect(await kinds()).toEqual(["new_account"]);
  });

  it("can have statements of payments too, as long as both say the same", async () => {
    await bring("3a", IN_3A, DOCUMENTS["pillar-3a.pdf"]);
    expect(await bring("other", payments("500.00"), printed("500.00"), "submit_reading")).toMatchObject({
      status: "pending",
    });
    expect(await bring("same", payments("10100.00"), printed("10'100.00"), "submit_reading")).toMatchObject({
      status: "filed",
    });
    expect(await local.db.$count(accounts)).toBe(1);
  });
});

describe("a depot with the number of its cash account", () => {
  const withoutCash = DEPOT.positions.slice(0, 3);
  const rows = [
    ["Musterfonds Welt", "CH0000000015", "120", "CHF 101.20", "", "12'144.00"],
    ["Sample ETF America", "IE00SAMPLE04", "15.5", "USD 80.00", "0.76", "942.40"],
    ["1.5% Musterstadt 2031", "CH0000000023", "5'000", "98.50%", "12.50", "4'925.00"],
  ];
  const ONLY_SECURITIES = { ...DEPOT, total: "18023.90", positions: withoutCash };
  const bringDepot = (id = "depot", values: object = {}) =>
    bring(
      id,
      { ...ONLY_SECURITIES, ...values },
      depot({ positions: rows, total: "18'023.90", ...values, number: NUMBERS }),
    );
  const NUMBER = "CH00 0000 0000 0000 0777 7";
  const CASH_NUMBER = "CH00 0000 0000 0000 0123 4";
  const NUMBERS = `${NUMBER} ${CASH_NUMBER}`;
  const bringCash = (
    type = "everyday",
    numbers = [NUMBER],
    { id, start, end } = { id: "cash", start: "2026-11-01", end: "2026-11-30" },
  ) =>
    bring(
      id,
      {
        ...{ bank: "Musterbank", account_numbers: numbers, account_last_digits: null, account_type: type },
        ...{ currency: "CHF", holder_name: null, period_start: start, period_end: end },
        ...{ opening_balance: "500.00", total_before_rounding: null, closing_balance: "500.00", payments: [] },
      },
      statement({ number: NUMBERS, period: `${start} to ${end}`, opening: "500.00", closing: "500.00", payments: [] }),
      "submit_reading",
    );
  const balances = async () =>
    (await accountsFor("anna")).map(({ type, balance }) => `${type} ${balance}`).sort((a, b) => a.localeCompare(b));

  it.each(["everyday", "other"])(
    "is an account of its own, whichever comes first, next to one of type %s",
    async (type) => {
      await bringCash(type);
      expect(await bringDepot()).toMatchObject({
        status: "filed",
        folder: "Banks/Musterbank/Securities account 7777 CHF/2026",
      });
      const both = [`${type} 500.00`, "securities 18023.90"];
      expect(await balances()).toEqual(both);
      await emptyTables(local.client);
      await local.db.insert(users).values({ id: "anna", name: "Anna", isOwner: true, recoveryCodeHash: "x" });
      await bringDepot();
      expect(await bringCash(type)).toMatchObject({ status: "filed" });
      expect(await balances()).toEqual(both);
    },
  );

  it("gets its next statements without another question, also after the first import of the other is undone", async () => {
    await bringCash();
    await bringDepot();
    expect(await bringDepot("december", { date: "2026-12-31", day: "2026-12-31" })).toMatchObject({ status: "filed" });
    expect(
      await bringCash("everyday", [NUMBER], { id: "cash-december", start: "2026-12-01", end: "2026-12-31" }),
    ).toMatchObject({
      status: "filed",
    });
    expect(await local.db.$count(accounts)).toBe(2);
    for (const { id, name } of await local.db.select().from(documents)) {
      if (name.startsWith("cash")) {
        await undoImport("anna", id);
      }
    }
    expect(await bringDepot("october", { date: "2026-10-31", day: "2026-10-31" })).toMatchObject({ status: "filed" });
    expect(await bringCash()).toMatchObject({ status: "filed" });
    expect(await balances()).toEqual(["everyday 500.00", "securities 18023.90"]);
    expect(await kinds()).toEqual(["new_account", "new_account"]);
  });

  it("isn't mixed up if the document prints both numbers", async () => {
    await bringCash("everyday", [CASH_NUMBER]);
    await bringDepot("depot", { account_numbers: [CASH_NUMBER, NUMBER] });
    expect(await bringDepot("december", { date: "2026-12-31", day: "2026-12-31" })).toMatchObject({
      folder: "Banks/Musterbank/Securities account 7777 CHF/2026",
    });
    expect(await balances()).toEqual(["everyday 500.00", "securities 18023.90"]);
    expect(await kinds()).toEqual(["new_account", "new_account"]);
  });

  it("waits if its value includes the cash, which would count twice", async () => {
    await bringCash();
    expect(await bring("depot", DEPOT, DOCUMENTS["depot.pdf"])).toMatchObject({ status: "pending" });
    await emptyTables(local.client);
    await local.db.insert(users).values({ id: "anna", name: "Anna", isOwner: true, recoveryCodeHash: "x" });
    await bring("depot", DEPOT, DOCUMENTS["depot.pdf"]);
    expect(await bringCash()).toMatchObject({ status: "pending" });
    expect(await reasons()).toEqual(["unclear_account"]);
  });

  it("gets its trades in its own folder, and the cash account its other papers", async () => {
    await bringCash();
    await bringDepot();
    const paper = {
      ...{ title: "Purchase", sender: "Musterbank", is_bank: true, date: "2026-11-05" },
      ...{ account_number: NUMBER, currency: "CHF" },
    };
    const folderOf = async (kind: string) =>
      (await bring(kind, { ...paper, kind }, Buffer.from(""), "file_document")).folder;
    expect(await folderOf("trade")).toContain("Securities account 7777 CHF");
    expect(await folderOf("letter")).not.toContain("Securities account 7777 CHF");
  });
});

it("isn't taken for a card whose number ends alike", async () => {
  const digits = { account_numbers: [], account_last_digits: "7777" };
  await bring("depot", { ...DEPOT, ...digits }, depot({ number: "XXXX 7777" }));
  const bill = {
    ...{ bank: "Musterbank", ...digits, account_type: "card", currency: "CHF", holder_name: null },
    ...{ period_start: "2026-12-01", period_end: "2026-12-31", opening_balance: "0.00", closing_balance: "-45.60" },
    total_before_rounding: null,
    payments: [{ date: "2026-12-05", amount: "-45.60", text: "Shop", payee: null, category: null }],
  };
  const paid = [["2026-12-05", "Shop", "-45.60"]];
  const document = statement({ number: "XXXX 7777", period: "", opening: "0.00", payments: paid, closing: "-45.60" });
  await bring("bill", bill, document, "submit_reading");
  expect(await local.db.$count(accounts)).toBe(2);
  expect(await local.db.$count(flags)).toBeGreaterThan(1);
});
