import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { certificate, DOCUMENTS, MORTGAGE, statement } from "../../../scripts/sample-documents.mjs";
import { POST as upload } from "@/app/api/import/upload/route";
import type { LoanReading } from "@/lib/import/loan";
import { accountsFor } from "@/server/accounts";
import { savePlan } from "@/server/amortization";
import { useDatabase } from "@/server/db/client";
import { accounts, borrowers, documents, statements, terms, users } from "@/server/db/schema";
import { loanOf, statementsOf, toCheck } from "@/server/figures";
import { answerFigures, undoImport } from "@/server/import/review";
import { currentDryRun, dryRunReport, startDryRun } from "@/server/import/dry-run";
import { registerTools } from "@/server/import/tools";

// What was owed on a loan, from Claude's reading to the database. import.test.ts has what every statement shares.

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

type Reading = Omit<LoanReading, "file">;
const PART = { debt: "500000.00", rate: "1.25", days: 90, amount: "1562.50" };
const NOTICE: Reading = {
  ...{ bank: "Musterbank", account_numbers: ["CH00 0000 0000 0000 0999 1"], account_last_digits: null },
  ...{ account_type: "mortgage", currency: "CHF", holder_name: "Anna Muster", date: "2026-12-10" },
  ...{ debt: "500000.00", rate: "1.25", rate_kind: "fixed", margin: null, interest: [PART] },
  ...{ interest_from: "2026-10-01", interest_to: "2026-12-31", repayment: "2500.00", fees: null },
  ...{ amount_due: "4062.50", due_day: "2026-12-31", fixed_until: "2030-03-31" },
  borrowers: [
    { name: "Anna Muster", share: "1/2" },
    { name: "Beat Muster", share: "1/2" },
  ],
};

async function bring(id: string, reading: object, document: Buffer, tool = "submit_loan") {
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
const only = async () => (await accountsFor("anna"))[0]?.id ?? "";

/** A yearly statement that only says what is owed. */
const yearly = (date: string, debt: string): [Reading, Buffer] => [
  {
    ...{ ...NOTICE, date, debt, rate: null, interest: [], interest_from: null, interest_to: null },
    ...{ repayment: null, amount_due: null, due_day: null, fixed_until: null, borrowers: [] },
  },
  certificate({ ...MORTGAGE, day: date, rows: [["Debt", debt]] }),
];

it("a notice says what is owed, its interest and who owes it", async () => {
  expect(await bring("notice", NOTICE, DOCUMENTS["mortgage.pdf"])).toEqual({
    status: "filed",
    name: "2026-12-10 Musterbank Mortgage 9991 CHF Interest statement.pdf",
    folder: "Banks/Musterbank/Mortgage 9991 CHF/2026",
  });
  expect(await accountsFor("anna")).toMatchObject([
    { type: "mortgage", balance: "-500000.00", balanceDay: "2026-12-10" },
  ]);
  const [stored] = await statementsOf("anna", await only());
  expect(stored).toMatchObject({ kind: "loan", firstDay: "2026-12-10" });
  const share = { numerator: 1, denominator: 2 };
  expect(await loanOf("anna", stored?.id ?? "")).toMatchObject({
    terms: {
      ...{ rate: "1.25", rateKind: "fixed", margin: null, fixedUntil: "2030-03-31", interest: "1562.50" },
      ...{ interestFrom: "2026-10-01", interestTo: "2026-12-31" },
      ...{ repayment: "2500.00", fees: null, amountDue: "4062.50", dueDay: "2026-12-31" },
    },
    borrowers: [
      { name: "Anna Muster", ...share },
      { name: "Beat Muster", ...share },
    ],
  });
  expect(await loanOf("nobody", stored?.id ?? "")).toEqual({ terms: null, borrowers: [] });
  expect(await kinds()).toEqual(["new_account"]);
});

it("a notice with SARON says so, and what the bank adds", async () => {
  const reading = {
    ...{ ...NOTICE, account_numbers: ["CH00 0000 0000 0000 0999 4"], debt: "300000.00", rate: "0.95" },
    ...{ rate_kind: "saron", margin: "0.85", fixed_until: null, repayment: null, amount_due: "728.35" },
    ...{ interest: [{ debt: "300000.00", rate: "0.95", days: 92, amount: "728.35" }] },
    borrowers: [{ name: "Anna Muster", share: null }],
  };
  const wrong = { ...reading, margin: "0.80" };
  expect(await bring("wrong", wrong, DOCUMENTS["mortgage-saron.pdf"])).toMatchObject({ status: "read_again" });
  expect(await bring("saron", reading, DOCUMENTS["mortgage-saron.pdf"])).toMatchObject({ status: "filed" });
  const [stored] = await statementsOf("anna", await only());
  expect(await loanOf("anna", stored?.id ?? "")).toMatchObject({
    terms: { rate: "0.95", rateKind: "saron", margin: "0.85", fixedUntil: null },
  });
});

it("is gone with all it says after an undo", async () => {
  await bring("notice", NOTICE, DOCUMENTS["mortgage.pdf"]);
  const [document] = await local.db.select({ id: documents.id }).from(documents);
  expect(await undoImport(document?.id ?? "")).toBe(true);
  expect([await local.db.$count(terms), await local.db.$count(borrowers)]).toEqual([0, 0]);
});

it.each<[string, Partial<Reading>]>([
  ["the fees", { fees: "3.00", amount_due: null }],
  ["SARON", { rate_kind: "saron" }],
  ["a borrower", { borrowers: [{ name: "Carla Muster", share: null }] }],
  ["the number", { account_numbers: ["CH00 0000 0000 0000 0999 2"] }],
])("is read again if the document doesn't print %s", async (_what, values) => {
  const answer = await bring("notice", { ...NOTICE, ...values }, DOCUMENTS["mortgage.pdf"]);
  expect(answer).toMatchObject({ status: "read_again" });
  expect(await local.db.$count(statements)).toBe(0);
});

it("gets no ticket if the interest doesn't follow from the debt", async () => {
  const reading = { ...NOTICE, interest: [{ ...PART, amount: "1526.50" }], amount_due: "4026.50" };
  expect(await bring("notice", reading, DOCUMENTS["mortgage.pdf"])).toMatchObject({
    status: "read_again",
    problems: [expect.stringContaining("isn't the interest")],
  });
});

it("somebody is asked if a day isn't printed, or nothing shows how the debt is proven", async () => {
  await bring("notice", { ...NOTICE, fixed_until: "2031-03-31" }, DOCUMENTS["mortgage.pdf"]);
  expect(await kinds()).toEqual(["new_account", "unproven"]);
  await bring("year", ...yearly("2026-12-31", "497500.00"));
  expect(await kinds()).toEqual(["new_account", "unproven", "unproven"]);
  expect(await local.db.$count(accounts)).toBe(1);
});

it("somebody is asked once if the debt isn't what was expected, and can take it back", async () => {
  await bring("notice", NOTICE, DOCUMENTS["mortgage.pdf"]);
  await bring("extra", ...yearly("2026-12-31", "100000.00"));
  expect(await kinds()).toEqual(["new_account", "unexpected_debt"]);
  const flag = (await toCheck("anna")).questions.find(({ kind }) => kind === "unexpected_debt");
  expect(await answerFigures(flag?.id ?? "", false)).toBe(true);
  expect(await accountsFor("anna")).toMatchObject([{ balance: "-500000.00" }]);
});

it("compares a debt with the plan somebody typed in", async () => {
  await bring("notice", NOTICE, DOCUMENTS["mortgage.pdf"]);
  const plan = { firstDay: "2026-12-15", lastDay: null, every: "quarter", amount: "5000.00", rate: null } as const;
  expect(await savePlan("anna", await only(), plan)).toBe(true);
  // The notice alone leads to 497500.00.
  await bring("year", ...yearly("2026-12-31", "495000.00"));
  expect(await kinds()).toEqual(["new_account", "unproven"]);
});

it("a loan that is paid off as expected needs no look at its value", async () => {
  await bring("notice", { ...NOTICE, ...lastNotice }, lastDocument);
  await bring("end", ...yearly("2026-12-31", "0"));
  expect(await accountsFor("anna")).toMatchObject([{ balance: "0.00" }]);
  expect(await kinds()).toEqual(["new_account", "unproven"]);
});
const lastNotice = { repayment: "500000.00", amount_due: "501562.50" };
const lastDocument = certificate({
  ...MORTGAGE,
  rows: [...MORTGAGE.rows, ["Repayment of all", "500'000.00"], ["Amount due", "501'562.50"]],
});

it("counts a day once, and waits if the debt is another", async () => {
  await bring("notice", NOTICE, DOCUMENTS["mortgage.pdf"]);
  expect(await bring("again", ...yearly("2026-12-10", "500000.00"))).toMatchObject({ status: "duplicate" });
  expect(await bring("other", ...yearly("2026-12-10", "500001.00"))).toMatchObject({ status: "pending" });
});

it("a loan's account with everything between two balances is proven like any statement", async () => {
  const reading = {
    ...{ bank: "Musterbank", account_numbers: NOTICE.account_numbers, account_last_digits: null, currency: "CHF" },
    ...{ account_type: "loan", holder_name: "Anna Muster", total_before_rounding: null },
    ...{ period_start: "2026-11-01", period_end: "2026-11-30" },
    ...{ opening_balance: "-9000.00", closing_balance: "-8530.00" },
    payments: [
      { date: "2026-11-30", amount: "-30.00", text: "Interest", payee: null, category: "loan_interest" },
      { date: "2026-11-30", amount: "500.00", text: "Payment", payee: null, category: "loan_payment" },
    ],
  };
  const document = statement({
    number: "CH00 0000 0000 0000 0999 1",
    opening: "-9'000.00",
    payments: [
      ["2026-11-30", "Interest", "-30.00"],
      ["2026-11-30", "Payment", "500.00"],
    ],
    closing: "-8'530.00",
  });
  expect(await bring("account", reading, document, "submit_reading")).toMatchObject({
    name: "2026-11-30 Musterbank Loan 9991 CHF Account statement.pdf",
  });
  // What comes next goes on from its balance.
  await bring("year", ...yearly("2026-12-31", "8530.00"));
  expect(await kinds()).toEqual(["new_account", "unproven"]);
});

it("a dry run compares the next document with what the one before said", async () => {
  await startDryRun();
  const run = (await currentDryRun())?.id ?? "";
  await bring("notice", { ...NOTICE, run }, DOCUMENTS["mortgage.pdf"]);
  const [reading, document] = yearly("2026-12-31", "100000.00");
  expect(await bring("extra", { ...reading, run }, document)).toEqual({ status: "noted" });
  const { files } = await dryRunReport(run);
  expect(files.map(({ judged }) => judged?.questions)).toEqual([["new_account"], ["unexpected_debt"]]);
  expect(JSON.stringify(files)).not.toContain("Anna Muster");
  expect(await local.db.$count(statements)).toBe(0);
});
