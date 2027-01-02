import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { DOCUMENTS, SAMPLE_NUMBER, SEVERAL_ACCOUNTS, severalAccounts } from "../../../scripts/sample-documents.mjs";
import { POST as upload } from "@/app/api/import/upload/route";
import { anonymousSummary } from "@/lib/dry-run";
import type { AccountsReading } from "@/lib/import/statement";
import { accountsFor } from "@/server/accounts";
import { useDatabase } from "@/server/db/client";
import { accountNumbers, accounts, documents, dryRunFiles, payments, statements, users } from "@/server/db/schema";
import { toCheck } from "@/server/figures";
import { currentDryRun, dryRunReport, startDryRun } from "@/server/import/dry-run";
import { answerNewAccounts, undoImport } from "@/server/import/review";
import { registerTools } from "@/server/import/tools";

// One document with payments of several accounts. import.test.ts has what every statement shares.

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

type Account = AccountsReading["accounts"][number];
const payment = (date: string, amount: string, text: string) => ({ date, amount, text, payee: null, category: null });
const SHARED = {
  ...{ account_last_digits: null, currency: "CHF", holder_name: "Anna Muster", total_before_rounding: null },
  ...{ period_start: "2026-11-01", period_end: "2026-11-30", part_name: null },
};
const PRIVATE: Account = {
  ...{ ...SHARED, account_numbers: [SAMPLE_NUMBER], account_type: "everyday" },
  ...{ opening_balance: "1000.00", closing_balance: "5550.50" },
  payments: [
    payment("2026-11-05", "5250.50", "Salary Example Ltd"),
    payment("2026-11-10", "-500.00", "To savings"),
    payment("2026-11-15", "-200.00", "To Holidays"),
  ],
};
const SAVINGS: Account = {
  ...{ ...SHARED, account_numbers: ["CH00 0000 0000 0000 0567 1"], account_type: "savings" },
  ...{ opening_balance: "10000.00", closing_balance: "10500.00" },
  payments: [payment("2026-11-10", "500.00", "From private account")],
};
const POT: Account = {
  ...{ ...SHARED, account_numbers: [SAMPLE_NUMBER], part_name: "Holidays", account_type: "savings" },
  ...{ opening_balance: "0.00", closing_balance: "200.00" },
  payments: [payment("2026-11-15", "200.00", "From private account")],
};
const ALL = [PRIVATE, SAVINGS, POT];

async function call(tool: string, input: object) {
  return JSON.parse((await tools.get(tool)?.(input))?.content[0]?.text ?? "null");
}
async function bring(id: string, all: Account[], document = DOCUMENTS["several-accounts.pdf"], run = "import") {
  const file = { id: `file:///drive/${id}`, name: `${id}.pdf` };
  const answer = await call("submit_accounts", { run, file, bank: "Musterbank", accounts: all });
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
const balances = async () =>
  (await accountsFor("anna")).map(({ type, lastDigits, balance }) => [type, lastDigits, balance]).sort();
const questions = async () => (await toCheck("anna")).questions.map(({ kind }) => kind);

const PLACE = {
  status: "filed",
  name: "2026-11-30 Musterbank Checking account 1234 CHF and others Account statement.pdf",
  folder: "Banks/Musterbank/Several accounts/2026",
};
const NOVEMBER = [
  ["everyday", "1234", "5550.50"],
  ["savings", "1234", "200.00"],
  ["savings", "5671", "10500.00"],
];

it("gives each account and savings pot its own balance and payments", async () => {
  expect(await bring("november", ALL)).toEqual(PLACE);
  expect(await balances()).toEqual(NOVEMBER);
  expect(await local.db.$count(payments)).toBe(5);
  // Nothing is unproven: an amount in one account doesn't make another doubtful.
  expect(await questions()).toEqual(["new_account", "new_account", "new_account"]);
  expect(await bring("november", ALL)).toEqual(PLACE);
  expect(await bring("copy", ALL)).toMatchObject({ status: "duplicate" });
});

it("finds all of them again in the next document, also the pot without a number", async () => {
  await bring("november", ALL);
  const december = ALL.map((account) => ({
    ...{ ...account, period_start: "2026-12-01", period_end: "2026-12-31", payments: [] },
    opening_balance: account.closing_balance,
  }));
  const document = severalAccounts(
    SEVERAL_ACCOUNTS.map((account) => ({ ...account, opening: account.closing, payments: [] })),
    "2026-12-01 to 2026-12-31",
  );
  expect(await bring("december", december, document)).toMatchObject({ status: "filed" });
  expect(await balances()).toEqual(NOVEMBER);
  expect(await local.db.$count(statements)).toBe(6);
  expect(await questions()).toEqual(["new_account", "new_account", "new_account"]);
});

it("is told whose several new accounts are at once", async () => {
  await bring("november", ALL);
  const [first = "", ...others] = (await toCheck("anna")).questions.map(({ id }) => id);
  const ofAnna = () => local.db.$count(accounts, eq(accounts.holderId, "anna"));
  expect(await answerNewAccounts("anna", [first, ...others], "nobody")).toBe(false);
  expect(await questions()).toHaveLength(3);
  // Somebody else has answered one in the meantime.
  expect(await answerNewAccounts("anna", [first], null)).toBe(true);
  expect(await answerNewAccounts("anna", [first, ...others], "anna")).toBe(true);
  expect(await questions()).toEqual([]);
  expect(await ofAnna()).toBe(2);
  expect(await answerNewAccounts("anna", [first, ...others], "anna")).toBe(false);
});

it("imports all accounts or none", async () => {
  await bring("november", [PRIVATE, SAVINGS]);
  const [document] = await local.db.select({ id: documents.id }).from(documents);
  await undoImport("anna", document?.id ?? "");
  expect(await local.db.$count(statements)).toBe(0);
  const other = { ...SAVINGS, opening_balance: "9000.00", closing_balance: "9500.00" };
  const before = severalAccounts(
    SEVERAL_ACCOUNTS.map((account, i) =>
      i === 1 ? { ...account, opening: "9'000.00", closing: "9'500.00" } : account,
    ),
  );
  expect(await bring("before", [other, POT], before)).toMatchObject({ status: "filed" });
  expect(await bring("november", ALL)).toMatchObject({ status: "pending", folder: "Pending" });
  expect(await local.db.$count(statements)).toBe(2);
});

it("names the file by the whole time if its accounts have different periods", async () => {
  const later = { ...SAVINGS, period_start: "2026-11-10" };
  const earlier = { ...PRIVATE, period_start: "2026-10-20" };
  expect((await bring("mixed", [later, earlier])).name).toBe(
    "2026-11-30 Musterbank Checking account 1234 CHF and others Account statement from 2026-10-20.pdf",
  );
});

it("tells many pots of one account apart", async () => {
  const names = ["Holidays", "Car", "Gifts", "Taxes", "Home"];
  const titles = names.map((name) => ({ ...SEVERAL_ACCOUNTS[2], title: `Savings pot ${name}` }));
  const pots = names.map((part_name) => ({ ...POT, part_name }));
  const document = severalAccounts([...SEVERAL_ACCOUNTS.slice(0, 1), ...titles] as typeof SEVERAL_ACCOUNTS);
  expect(await bring("pots", [PRIVATE, ...pots], document)).toMatchObject({ status: "filed" });
  const labels = await local.db.select({ label: accounts.fileLabel }).from(accounts);
  expect(new Set(labels.map(({ label }) => label)).size).toBe(6);
});

it.each<[string, Account[], string]>([
  ["one doesn't add up", [PRIVATE, { ...SAVINGS, closing_balance: "10600.00" }], "Account 2: The opening balance"],
  ["two have the same number", [PRIVATE, { ...POT, part_name: null }], "same number and currency"],
  ["a pot has no number to belong to", [PRIVATE, { ...POT, account_numbers: [], account_last_digits: "1234" }], "part"],
  ["a pot isn't in the document", [PRIVATE, { ...POT, part_name: "Boat" }], "Account 2: The account number"],
  [
    "a number isn't in the document",
    [PRIVATE, { ...SAVINGS, account_numbers: ["CH0000000000000005672"] }],
    "Account 2",
  ],
])("is read again if %s", async (_what, all, problem) => {
  expect(await bring("wrong", all)).toMatchObject({
    status: "read_again",
    problems: expect.arrayContaining([expect.stringContaining(problem)]),
  });
  expect(await local.db.$count(statements)).toBe(0);
});

it("wants an amount printed for each account it is in", async () => {
  const twice = { ...SAVINGS, payments: [...SAVINGS.payments, payment("2026-11-12", "5250.50", "From elsewhere")] };
  const all = [PRIVATE, { ...twice, closing_balance: "15750.50" }];
  const document = severalAccounts(
    SEVERAL_ACCOUNTS.map((account, i) => (i === 1 ? { ...account, closing: "15'750.50" } : account)),
  );
  expect(await bring("twice", all, document)).toMatchObject({
    status: "read_again",
    problems: [expect.stringContaining("all accounts together")],
  });
});

describe("pots that are one line in an overview", () => {
  const POTS: Account = {
    ...{ ...POT, part_name: "Spaces", closing_balance: "200.35" },
    payments: [...POT.payments, payment("2026-11-30", "0.35", "Spaces")],
  };
  // The transfer is printed once, and the interest only in the overview.
  const document = severalAccounts([
    { ...SEVERAL_ACCOUNTS[0] },
    {
      title: "Spaces",
      opening: "0.00",
      payments: [["", "Incomings", "200.35 of it interest 0.35"]],
      closing: "200.35",
    },
    { title: "Total", opening: "1'000.00", payments: [], closing: "5'750.85" },
  ] as typeof SEVERAL_ACCOUNTS);

  it("are one account, whose transfers need to be printed only once", async () => {
    expect(await bring("pots", [PRIVATE, POTS], document)).toMatchObject({ status: "filed" });
    expect(await balances()).toEqual([
      ["everyday", "1234", "5550.50"],
      ["savings", "1234", "200.35"],
    ]);
    expect(await questions()).toEqual(["new_account", "new_account"]);
  });

  it("are read again if the other account has no such payment that day", async () => {
    const [moved, interest] = POTS.payments;
    const other = { ...POTS, payments: [{ ...moved, date: "2026-11-16" }, interest] } as Account;
    expect(await bring("pots", [PRIVATE, other], document)).toMatchObject({ status: "read_again" });
  });

  it("aren't asked about if nothing happened and the document only adds up the balances", async () => {
    const quiet = [PRIVATE, POTS].map((account) => ({
      ...account,
      opening_balance: account.closing_balance,
      payments: [],
    }));
    const printed = severalAccounts([
      { title: `Private account ${SAMPLE_NUMBER}`, opening: "5'550.50", payments: [], closing: "5'550.50" },
      { title: "Spaces", opening: "200.35", payments: [], closing: "200.35" },
      { title: "Total", opening: "5'750.85", payments: [], closing: "5'750.85" },
    ]);
    expect(await bring("quiet", quiet, printed)).toMatchObject({ status: "filed" });
    expect(await questions()).toEqual(["new_account", "new_account"]);
  });
});

it("keeps no name of a pot, and says in a dry run how many accounts there are", async () => {
  await startDryRun();
  const run = (await currentDryRun())?.id ?? "";
  expect(await bring("november", ALL, undefined, run)).toEqual({ status: "noted" });
  const kept = JSON.stringify(await local.db.select({ outcome: dryRunFiles.outcome }).from(dryRunFiles));
  expect(kept).not.toContain("Holidays");
  const { files } = await dryRunReport(run);
  expect(files[0]?.judged).toEqual({ ...PLACE, questions: ["new_account"], reason: null });
  expect(files[0]?.outcome).toMatchObject({ count: 3, more: [{ count: 1 }, { count: 1 }] });
  expect(anonymousSummary(files)).toContain("3 accounts");
  expect(await local.db.$count(accountNumbers)).toBe(0);
});
