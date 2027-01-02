import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { certificate, depot, DIVIDEND, DOCUMENTS, PURCHASE } from "../../../scripts/sample-documents.mjs";
import { POST as upload } from "@/app/api/import/upload/route";
import { anonymousSummary } from "@/lib/dry-run";
import { accountsFor } from "@/server/accounts";
import { useDatabase } from "@/server/db/client";
import { documents, trades, users } from "@/server/db/schema";
import { documentWithLog, toCheck } from "@/server/figures";
import { currentDryRun, dryRunReport, startDryRun } from "@/server/import/dry-run";
import { answerFigures, undoImport } from "@/server/import/review";
import { registerTools } from "@/server/import/tools";
import { rankedSecurities, returnsOf, tradesOf } from "@/server/trades";

// What happened in a depot, from Claude's reading to its return. import.test.ts has what every document shares.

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

const file = (id: string) => ({ id: `file:///drive/${id}`, name: `${id}.pdf` });
const call = async (tool: string, input: object, run = "import") =>
  JSON.parse((await tools.get(tool)?.({ run, ...input }))?.content[0]?.text ?? "null");
async function bring(id: string, tool: string, reading: object, document: Buffer, run?: string) {
  const answer = await call(tool, { file: file(id), ...reading }, run);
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

const NUMBER = "CH00 0000 0000 0000 0777 7";
const DEPOT = { bank: "Musterbank", account_numbers: [NUMBER], account_last_digits: null };
const IN_PERCENT = { price_in_percent: false };
/** The sample ETF and fund, without cash or rates, so that two statements are enough for a return. */
const holdings = (day: string, units: [etf: string, value: string], total: string): [object, Buffer] => {
  const position = { ...IN_PERCENT, accrued_interest: null, purchase_price: null, cash_account_number: null };
  const fund = { ...{ name: "Musterfonds Welt", isin: "CH0000000015", class: "shares", currency: "CHF" }, ...position };
  const etf = {
    ...{ name: "Sample ETF America", isin: "IE00SAMPLE04", class: "shares", currency: "USD" },
    ...position,
  };
  return [
    {
      ...{ ...DEPOT, account_type: "securities", currency: "CHF", holder_name: null, date: day, total },
      positions: [
        { ...fund, units: "120", price: "100.00", exchange_rate: null, value: "12000.00" },
        { ...etf, units: units[0], price: "80.00", exchange_rate: "0.80", value: units[1] },
      ],
    },
    depot({
      ...{ day, total },
      positions: [
        ["Musterfonds Welt", "CH0000000015", "120", "CHF 100.00", "", "12000.00"],
        ["Sample ETF America", "IE00SAMPLE04", units[0], "USD 80.00", "0.80", units[1]],
      ],
    }),
  ];
};
const bringNovember = () =>
  bring("november", "submit_holdings", ...holdings("2026-11-30", ["5", "320.00"], "12320.00"));
const bringDecember = () =>
  bring("december", "submit_holdings", ...holdings("2026-12-31", ["15", "960.00"], "12960.00"));

const NO_RATE = { exchange_rate: null, reference: null, accrued_interest: null, ...IN_PERCENT };
const BOUGHT = {
  ...DEPOT,
  ...{ title: "Purchase", date: "2026-12-15" },
  trades: [
    {
      ...{ ...NO_RATE, kind: "buy", date: "2026-12-15", name: "Sample ETF America", isin: "IE00SAMPLE04" },
      ...{ units: "10", price: "82.50", currency: "USD", exchange_rate: "0.80", reference: "55-1234" },
      charges: [
        { kind: "fee", amount: "20.00", currency: "CHF" },
        { kind: "fee", amount: "1.00", currency: "CHF" },
      ],
      ...{ amount: "681.00", amount_currency: "CHF" },
    },
  ],
};
const PAID_OUT = {
  ...DEPOT,
  ...{ title: "Dividend", date: "2026-12-10" },
  trades: [
    {
      ...{ ...NO_RATE, kind: "income", date: "2026-12-10", name: "Musterfonds Welt", isin: "CH0000000015" },
      ...{ units: "120", price: "1.60", currency: "CHF", amount: "124.80", amount_currency: "CHF" },
      charges: [{ kind: "swiss_tax", amount: "67.20", currency: "CHF" }],
    },
  ],
};
const bringPurchase = (id = "purchase", values: object = {}) =>
  bring(id, "submit_trades", { ...BOUGHT, ...values }, DOCUMENTS["purchase.pdf"]);
const bringDividend = () => bring("dividend", "submit_trades", PAID_OUT, DOCUMENTS["dividend.pdf"]);

const returns = async () => {
  const [account] = await accountsFor("anna");
  return returnsOf("anna", { id: account?.id ?? "", currency: "CHF" });
};
const reasons = async () =>
  (await local.db.select({ reason: documents.reason }).from(documents)).flatMap(({ reason }) => reason ?? []);

describe("a purchase", () => {
  beforeEach(bringNovember);

  it("is filed with its depot, and its figures are stored", async () => {
    const filed = await bringPurchase();
    expect(filed).toEqual({
      status: "filed",
      name: "2026-12-15 Musterbank Purchase.pdf",
      folder: "Banks/Musterbank/Securities account 7777 CHF/Documents/2026",
    });
    expect(await call("check_inbox", { files: [file("purchase")] })).toMatchObject({ files: [filed] });
    const [account] = await accountsFor("anna");
    const [stored, ...others] = await tradesOf("anna", [account?.id ?? ""]);
    expect(others).toEqual([]);
    expect(stored).toMatchObject({
      ...{ kind: "buy", day: "2026-12-15", isin: "IE00SAMPLE04", units: "10", price: "82.50", currency: "USD" },
      ...{ amount: "681.00", amountCurrency: "CHF", fees: "21.00", swissTax: "0.00", otherTax: "0.00" },
    });
    expect(stored?.reference).not.toContain("1234");
    expect(await tradesOf("nobody", [account?.id ?? ""])).toEqual([]);
    expect((await toCheck("anna")).tradeQuestions).toEqual([]);
  });

  it("explains the new units, and without it there is no return", async () => {
    await bringDecember();
    expect((await returns()).years).toMatchObject([
      {
        result: null,
        missing: [{ kind: "units", name: "Sample ETF America", before: "5", after: "15", expected: "5" }],
      },
    ]);
    await bringPurchase();
    await bringDividend();
    // 640 more in value, 681 paid and 192 received before taxes.
    expect((await returns()).years).toMatchObject([
      { year: "2026", fees: "21.00", missing: [], result: { gain: "151.00", income: "192.00", bought: "681.00" } },
    ]);
  });

  it("is ranked with the other securities, each by itself and in one currency", async () => {
    await bringDecember();
    await bringPurchase();
    const ranked = async (currency: string) =>
      (await rankedSecurities("anna", await accountsFor("anna"), currency))
        .filter(({ span }) => span === "2026")
        .map(({ name, result, gains }) => [name, result?.gain, gains?.currency, gains?.isIncomplete]);
    expect(await ranked("CHF")).toEqual([
      ["Musterfonds Welt", "0.00", "CHF", true],
      ["Sample ETF America", "-41.00", "USD", true],
    ]);
    // Without a rate for the day, there is none.
    expect((await ranked("EUR")).map(([, gain]) => gain)).toEqual([undefined, undefined]);
  });

  it("counts once if a second document has it, and stays if one of them is undone", async () => {
    await bringPurchase();
    const copy = certificate({ ...PURCHASE, rows: [...PURCHASE.rows, ["Copy"]] });
    expect(await bring("copy", "submit_trades", BOUGHT, copy)).toMatchObject({ status: "filed" });
    expect((await returns()).trades).toHaveLength(1);
    const [document] = await local.db
      .select({ id: documents.id })
      .from(documents)
      .where(eq(documents.onedriveId, file("purchase").id));
    expect((await documentWithLog("anna", document?.id ?? ""))?.depotId).toBeTruthy();
    expect(await undoImport("anna", document?.id ?? "")).toBe(true);
    expect(await local.db.$count(trades)).toBe(1);
    expect((await returns()).trades).toHaveLength(1);
    expect(await call("check_inbox", { files: [file("purchase")] })).toMatchObject({ files: [{ status: "read" }] });
  });

  it("is a duplicate if it is the same file", async () => {
    await bringPurchase();
    expect(await bringPurchase("again")).toMatchObject({ status: "duplicate", folder: "Duplicates" });
    expect(await local.db.$count(trades)).toBe(1);
  });

  it("is read again if it was filed without its figures before", async () => {
    const paper = { kind: "trade", title: "Purchase", sender: "Musterbank", is_bank: true, date: "2026-12-15" };
    const old = await call("file_document", { file: file("purchase"), ...paper, account_number: null, currency: null });
    expect(old.folder).toBe("Banks/Musterbank/Documents/2026");
    expect(await call("check_inbox", { files: [file("purchase")] })).toMatchObject({ files: [{ status: "read" }] });
    expect(await bringPurchase()).toMatchObject({ folder: expect.stringContaining("7777") });
    expect(await local.db.$count(trades)).toBe(1);
    expect(await local.db.$count(documents)).toBe(2);
  });

  it.each([
    ["a figure", { price: "82.5", units: "10.0" }, /^2 of the figures/],
    ["the order", { reference: "55-1235" }, /^1 of the figures/],
  ])("is read again if the document doesn't print %s", async (_what, values, problem) => {
    const changed = { trades: BOUGHT.trades.map((trade) => ({ ...trade, ...values })) };
    expect(await bringPurchase("purchase", changed)).toEqual({
      status: "read_again",
      problems: [expect.stringMatching(problem)],
    });
    expect(await local.db.$count(trades)).toBe(0);
  });

  it("is read again if the depot's number isn't printed", async () => {
    expect(await bringPurchase("purchase", { account_numbers: ["CH00 0000 0000 0000 0123 4"] })).toMatchObject({
      problems: [expect.stringContaining("account number")],
    });
  });

  it("finds its depot by the last digits at its bank", async () => {
    const digits = { account_numbers: [], account_last_digits: "7777" };
    const owner = "Depot XXXX 7777, Anna Muster";
    const document = certificate({ ...PURCHASE, owner });
    expect(await bring("purchase", "submit_trades", { ...BOUGHT, ...digits }, document)).toMatchObject({
      status: "filed",
    });
    expect(
      await bring(
        "other",
        "submit_trades",
        { ...BOUGHT, ...digits, bank: "Beispielbank" },
        certificate({ owner, rows: [...PURCHASE.rows, ["x"]], day: PURCHASE.day }),
      ),
    ).toMatchObject({ status: "pending" });
  });
});

it("waits for a statement of its depot, and is read again then", async () => {
  expect(await bringPurchase()).toMatchObject({ status: "pending", folder: "Pending" });
  expect(await reasons()).toEqual(["unknown_depot"]);
  await bringNovember();
  expect(await bringPurchase()).toMatchObject({ status: "filed" });
});

describe("a fee", () => {
  const bringFee = () =>
    bring(
      "fee",
      "submit_trades",
      {
        ...{ ...DEPOT, title: "Custody fee", date: "2026-12-31" },
        trades: [
          {
            ...{
              ...NO_RATE,
              kind: "fee",
              date: "2026-12-31",
              name: "Depotgebühr",
              isin: null,
              units: null,
              price: null,
            },
            ...{ currency: "CHF", charges: [], amount: "36.00", amount_currency: "CHF" },
          },
        ],
      },
      certificate({ ...DIVIDEND, title: "Fee", day: "31.12.2026", rows: [["Depotgebühr", "CHF 36.00"]] }),
    );

  it("is asked about, as nothing proves it, and a wrong one is taken back", async () => {
    await bringNovember();
    expect(await bringFee()).toMatchObject({ status: "filed" });
    const { questions, tradeQuestions } = await toCheck("anna");
    expect(questions.map(({ kind }) => kind)).toEqual(["new_account"]);
    expect(tradeQuestions).toMatchObject([
      { document: { name: "fee.pdf" }, trades: [{ kind: "fee", amount: "36.00" }] },
    ]);
    expect(await answerFigures("anna", tradeQuestions[0]?.id ?? "", false)).toBe(true);
    expect(await local.db.$count(trades)).toBe(0);
    expect((await toCheck("anna")).tradeQuestions).toEqual([]);
  });
});

it("is judged in a dry run like in an import, and stores nothing", async () => {
  await startDryRun();
  const run = (await currentDryRun())?.id ?? "";
  expect(await bring("purchase", "submit_trades", BOUGHT, DOCUMENTS["purchase.pdf"], run)).toEqual({ status: "noted" });
  const { files } = await dryRunReport(run);
  expect(files[0]?.judged).toMatchObject({ status: "pending", reason: "unknown_depot" });
  expect(anonymousSummary(files)).toBe("1. trades, 1 entries: pending; reason unknown_depot");
  expect(JSON.stringify(files)).not.toContain("681.00");
  expect(await local.db.$count(trades)).toBe(0);
});
