import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { DOCUMENTS, ROUNDED_BILL, SAMPLE_NUMBER, statement } from "../../../scripts/sample-documents.mjs";
import { DELETE as removeAbsence } from "@/app/api/absences/[id]/route";
import { POST as addAbsence } from "@/app/api/accounts/[id]/absences/route";
import { PATCH as changeDocument } from "@/app/api/documents/[id]/route";
import { PATCH as answerFlag } from "@/app/api/flags/[id]/route";
import { POST as upload } from "@/app/api/import/upload/route";
import type { StatementReading } from "@/lib/import/statement";
import { isUnderImportLimit } from "@/server/auth/rate-limit";
import { sessionUser } from "@/server/auth/session";
import { useDatabase } from "@/server/db/client";
import { depositTermsOf } from "@/server/deadlines";
import {
  absences,
  accountNumbers,
  accounts,
  changeLog,
  documents,
  flags,
  importLog,
  payments,
  rateLimits,
  statements,
  uploads,
  users,
} from "@/server/db/schema";
import {
  allDocuments,
  documentWithLog,
  lastImport,
  missingOf,
  statementsOf,
  statementWithPayments,
  toCheck,
} from "@/server/figures";
import { markOf } from "@/server/import/account-number";
import { registerTools } from "@/server/import/tools";

// Who is signed in is faked; sign-in.test.ts has real sessions.
vi.mock("@/server/auth/session", () => ({ sessionUser: vi.fn() }));

// The whole import with a real database, as Claude uses it: the tools, then the upload.

let local: Awaited<ReturnType<typeof createLocalDb>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());
beforeEach(async () => {
  vi.useRealTimers();
  vi.stubEnv("IMPORT_KEY_HASH", "ab".repeat(32));
  vi.stubEnv("ACCOUNT_NUMBER_KEY", "made-up-key-for-account-numbers-in-tests");
  await emptyTables(local.client);
  await local.db.insert(users).values({ id: "anna", name: "Anna", isOwner: true, recoveryCodeHash: "x" });
});

const signIn = (userId: string) =>
  vi.mocked(sessionUser).mockResolvedValue({ id: userId, name: userId, isOwner: userId === "anna" });

type Tool = (input: unknown) => Promise<{ content: { text: string }[] }>;
const tools = new Map<string, Tool>();
registerTools({
  registerTool: (name: string, _options: unknown, tool: Tool) => tools.set(name, tool),
} as unknown as Parameters<typeof registerTools>[0]);
const call = async (name: string, input: unknown) =>
  JSON.parse((await tools.get(name)?.({ run: "import", ...(input as object) }))?.content[0]?.text ?? "null");
/** What Pica says about one moved file. */
async function confirmMove(moved: object) {
  const { done, others } = await call("confirm_move", { moved: [moved] });
  if (done === 1) {
    return "done";
  }
  const { id: _id, ...place } = others[0];
  return place;
}

const file = (id: string) => ({ id: `file:///drive/${id}`, name: `${id}.pdf` });
const NOVEMBER: Omit<StatementReading, "file"> = {
  bank: "Musterbank",
  account_numbers: [SAMPLE_NUMBER],
  account_last_digits: null,
  account_type: "everyday",
  currency: "CHF",
  holder_name: "Anna Muster",
  period_start: "2026-11-01",
  period_end: "2026-11-30",
  opening_balance: "1000.00",
  total_before_rounding: null,
  closing_balance: "4404.90",
  payments: [
    {
      date: "2026-11-05",
      amount: "5250.50",
      text: "Salary Example Ltd, from CH00 0000 0000 0000 0567 9",
      payee: "Salary Example Ltd, from CH00 0000 0000 0000 0567 9",
      category: "income",
    },
    {
      date: "2026-11-12",
      amount: "-1800.00",
      text: "Rent Sample Street",
      payee: "Sample Street",
      category: "property_upkeep",
    },
    { date: "2026-11-20", amount: "-45.60", text: "Corner Shop", payee: null, category: null },
  ],
};
const DECEMBER: typeof NOVEMBER = {
  ...NOVEMBER,
  period_start: "2026-12-01",
  period_end: "2026-12-31",
  opening_balance: "4404.90",
  closing_balance: "2604.90",
  payments: [
    {
      date: "2026-12-12",
      amount: "-1800.00",
      text: "Rent Sample Street",
      payee: "Sample Street",
      category: "property_upkeep",
    },
  ],
};
const DECEMBER_PRINTED = {
  period: "2026-12-01 to 2026-12-31",
  opening: "4'404.90",
  payments: [["2026-12-12", "Rent Sample Street", "-1'800.00"]],
  closing: "2'604.90",
};
const FILED = {
  status: "filed",
  name: "2026-11-30 Musterbank Checking account 1234 CHF Account statement.pdf",
  folder: "Banks/Musterbank/Checking account 1234 CHF/2026",
};

const send = (ticket: string, document: Buffer) =>
  upload(
    new Request("https://pica.example/api/import/upload", {
      method: "POST",
      headers: { authorization: `Bearer ${ticket}` },
      body: new Uint8Array(document),
    }),
  );
/** Submits a reading and uploads its document. Returns Pica's last answer. */
async function bring(id: string, reading: typeof NOVEMBER, document: Buffer) {
  const answer = await call("submit_reading", { file: file(id), ...reading });
  return answer.status === "upload" ? (await send(answer.ticket, document)).json() : answer;
}
const stored = async () => ({
  accounts: await local.db.$count(accounts),
  statements: await local.db.$count(statements),
  payments: await local.db.$count(payments),
});
const pendingReasons = async () =>
  (await local.db.select({ reason: documents.reason }).from(documents).where(eq(documents.status, "pending"))).map(
    ({ reason }) => reason,
  );

describe("a good statement", () => {
  it("is stored with its account and payments, and gets its name and folder", async () => {
    expect(await bring("good", NOVEMBER, DOCUMENTS["good.pdf"])).toEqual(FILED);
    expect(await stored()).toEqual({ accounts: 1, statements: 1, payments: 3 });
    const [account] = await local.db.select().from(accounts);
    expect(account).toMatchObject({
      type: "everyday",
      lastDigits: "1234",
      currency: "CHF",
      holderId: null,
      name: null,
    });
    const [found] = await local.db.select().from(statements);
    expect(found).toMatchObject({ opening: "1000.00", closing: "4404.90", printedName: "Anna Muster" });
    const read = await local.db
      .select({ payee: payments.payee, category: payments.category })
      .from(payments)
      .orderBy(payments.position);
    expect(read).toEqual([
      { payee: "Salary Example Ltd, from …5679", category: "income" },
      { payee: "Sample Street", category: "property_upkeep" },
      { payee: null, category: null },
    ]);
    expect(await local.db.select({ kind: flags.kind }).from(flags)).toEqual([{ kind: "new_account" }]);
    expect(await local.db.$count(uploads)).toBe(0);
  });

  it("has its first day in its name if it isn't for a whole month, also when it is asked for again", async () => {
    const reading = { ...NOVEMBER, period_start: "2026-11-03" };
    const filed = { ...FILED, name: FILED.name.replace(".pdf", " from 2026-11-03.pdf") };
    expect(await bring("good", reading, statement({ period: "2026-11-03 to 2026-11-30" }))).toEqual(filed);
    expect((await call("check_inbox", { files: [file("good")] })).files).toEqual([{ id: file("good").id, ...filed }]);
  });

  it("has the terms of a time deposit, if the document prints them", async () => {
    const time_deposit = { rate: "1.25", last_day: "2027-05-31" };
    const reading = { ...NOVEMBER, account_type: "time_deposit" as const, time_deposit };
    const document = (title: string) => statement({ title });
    expect(await bring("rate", reading, document("Until 31.05.2027 at 1.5 %, deposit"))).toMatchObject({
      status: "read_again",
    });
    const kinds = async () => (await local.db.select({ kind: flags.kind }).from(flags)).map(({ kind }) => kind);
    await bring("good", reading, document("Until 31.05.2027 at 1.25 %, deposit"));
    expect(await kinds()).toEqual(["new_account"]);
    const [account] = await local.db.select({ id: accounts.id }).from(accounts);
    expect(await depositTermsOf("anna", account?.id ?? "")).toMatchObject({
      terms: { rate: "1.25", lastDay: "2027-05-31" },
      isTyped: false,
    });
    // Its last day isn't printed, so somebody is asked.
    const december = { ...DECEMBER, account_type: "time_deposit" as const, time_deposit };
    await bring("december", december, statement({ ...DECEMBER_PRINTED, title: "At 1.25 %, deposit" }));
    expect(await kinds()).toContain("unproven");
  });

  it("leaves no full account number anywhere, also not while it waits for its document", async () => {
    const everything = async () => {
      const { rows } = await local.client.query<{ name: string }>(
        "SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public'",
      );
      const tables = await Promise.all(rows.map(({ name }) => local.client.query(`SELECT * FROM "${name}"`)));
      return JSON.stringify(tables.map(({ rows: content }) => content)).replace(/[ .-]/g, "");
    };
    const { ticket } = await call("submit_reading", { file: file("good"), ...NOVEMBER });
    const waiting = await everything();
    await send(ticket, DOCUMENTS["good.pdf"]);
    for (const text of [waiting, await everything()]) {
      expect(text).toContain("SalaryExampleLtd,from…5679");
      // Random IDs contain fewer zeros in a row by chance.
      expect(text).not.toMatch(/0{10}/);
    }
  });

  it("goes to the same account the next month, without asking again", async () => {
    await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
    expect(await bring("december", DECEMBER, DOCUMENTS["december.pdf"])).toEqual({
      ...FILED,
      name: "2026-12-31 Musterbank Checking account 1234 CHF Account statement.pdf",
    });
    expect(await stored()).toEqual({ accounts: 1, statements: 2, payments: 4 });
    expect(await local.db.$count(flags)).toBe(1);
  });

  it("keeps its folder when somebody changes the account's type and name", async () => {
    await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
    await local.db.update(accounts).set({ type: "savings", name: "Ferien" });
    const { folder } = await bring("december", DECEMBER, DOCUMENTS["december.pdf"]);
    expect(folder).toBe(FILED.folder);
  });
});

describe("recognizing an account", () => {
  const other = (number: string): [typeof NOVEMBER, Buffer] => [
    { ...NOVEMBER, account_numbers: [number] },
    statement({ number }),
  ];

  it("keeps two that end alike apart, also in their folders", async () => {
    await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
    const second = await bring("second", ...other("CH00 0000 0000 0000 9123 4"));
    expect(second.folder).toBe("Banks/Musterbank/Checking account 091234 CHF/2026");
    expect((await stored()).accounts).toBe(2);
  });

  it("keeps the currencies of one number apart", async () => {
    await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
    await bring("euro", { ...NOVEMBER, currency: "EUR" }, statement({ closing: "4'404.90 " }));
    expect((await stored()).accounts).toBe(2);
  });

  it("follows one whose number changed, if dates and balance go on, and says so", async () => {
    await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
    const number = "CH00 0000 0000 0000 7777 7";
    const document = statement({
      number,
      opening: "4'404.90",
      payments: [["2026-12-12", "Rent Sample Street", "-1'800.00"]],
      closing: "2'604.90",
    });
    await bring("december", { ...DECEMBER, account_numbers: [number] }, document);
    expect((await stored()).accounts).toBe(1);
    expect(await local.db.$count(accountNumbers)).toBe(2);
    expect((await local.db.select({ kind: flags.kind }).from(flags)).map(({ kind }) => kind)).toContain("new_number");
  });

  it("doesn't take an empty account for the next month of another empty one", async () => {
    const empty = { opening_balance: "0.00", closing_balance: "0.00", payments: [] };
    const document = (number: string) => statement({ number, opening: "0.00", payments: [], closing: "0.00" });
    const number = "CH00 0000 0000 0000 7777 7";
    await bring("one", { ...NOVEMBER, ...empty }, document(SAMPLE_NUMBER));
    await bring("two", { ...DECEMBER, ...empty, account_numbers: [number] }, document(number));
    expect(await stored()).toMatchObject({ accounts: 2, statements: 2 });
  });

  it("goes by the last digits if the bank prints no more, and asks if several fit", async () => {
    const card: typeof NOVEMBER = {
      ...NOVEMBER,
      account_numbers: [],
      account_last_digits: "1234",
      account_type: "card",
    };
    const document = (values = {}) => statement({ number: "XXXX 1234", ...values });
    expect((await bring("card", { ...card }, document())).folder).toBe("Banks/Musterbank/Credit card 1234 CHF/2026");
    const next = { opening: "4'404.90", payments: [["2026-12-12", "Rent", "-1'800.00"]], closing: "2'604.90" };
    await bring(
      "card-december",
      { ...DECEMBER, ...{ account_numbers: [], account_last_digits: "1234" } },
      document(next),
    );
    expect(await stored()).toMatchObject({ accounts: 1, statements: 2 });

    const [bank] = await local.db.select({ bankId: accounts.bankId }).from(accounts);
    const similar = { type: "other", lastDigits: "1234", currency: "CHF", fileLabel: "Account 1234 CHF" } as const;
    await local.db.insert(accounts).values({ bankId: bank?.bankId ?? "", ...similar });
    const again = await bring("card-again", { ...card, period_start: "2026-10-31" }, document({ period: "other" }));
    expect(again).toEqual({ status: "pending", name: "card-again.pdf", folder: "Pending" });
    expect(await pendingReasons()).toEqual(["unclear_account"]);
  });
});

describe("a card's bill rounded to 5 centimes", () => {
  const shop = { date: "2026-11-05", text: "Corner Shop", payee: null, category: null };
  const BILL: typeof NOVEMBER = {
    ...NOVEMBER,
    account_numbers: [],
    account_last_digits: "1234",
    account_type: "card",
    opening_balance: "0.00",
    total_before_rounding: "-123.47",
    closing_balance: "-123.45",
    payments: [
      { ...shop, amount: "-45.60" },
      { ...shop, amount: "-77.87" },
    ],
  };

  it("is imported with the rounding as a payment, and the next bill goes on from it", async () => {
    expect(await bring("bill", BILL, DOCUMENTS["card-rounded.pdf"])).toMatchObject({ status: "filed" });
    const added = await local.db
      .select({ amount: payments.amount, text: payments.text, day: payments.day })
      .from(payments)
      .orderBy(payments.position);
    expect(added.map(({ amount }) => amount)).toEqual(["-45.60", "-77.87", "0.02"]);
    expect(added[2]).toMatchObject({ text: "Rounded to 5 Rappen", day: "2026-11-30" });
    expect((await toCheck("anna")).questions.map(({ kind }) => kind)).toEqual(["new_account"]);

    const next = { opening: "-123.45", payments: [["2026-12-12", "Payment", "123.45"]], closing: "0.00" };
    const december = {
      ...BILL,
      period_start: "2026-12-01",
      period_end: "2026-12-31",
      opening_balance: "-123.45",
      total_before_rounding: null,
      closing_balance: "0.00",
      payments: [{ ...shop, date: "2026-12-12", amount: "123.45" }],
    };
    const document = statement({ number: "XXXX 1234", period: "2026-12-01 to 2026-12-31", ...next });
    expect(await bring("next", december, document)).toMatchObject({ status: "filed" });
  });

  it("has an account of its own if a bank account ends in the same digits", async () => {
    await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
    expect(await bring("bill", BILL, DOCUMENTS["card-rounded.pdf"])).toMatchObject({ status: "filed" });
    expect(await stored()).toMatchObject({ accounts: 2, statements: 2 });
  });

  it("is imported as before if the document prints the rounding as a line of its own", async () => {
    const reading = {
      ...BILL,
      total_before_rounding: null,
      payments: [...BILL.payments, { ...shop, text: "Rounding", amount: "0.02" }],
    };
    const line = ["2026-11-30", "Rounding", "0.02"];
    const document = statement({
      ...ROUNDED_BILL,
      beforeRounding: undefined,
      payments: [...ROUNDED_BILL.payments, line],
    });
    expect(await bring("bill", reading, document)).toMatchObject({ status: "filed" });
    expect((await stored()).payments).toBe(3);
  });

  describe("that only prints the exact total of the card", () => {
    const paid = ["100.00", "50.00"].map((amount) => ({ ...shop, text: "Paid to the card", amount }));
    const TOTALS: typeof NOVEMBER = {
      ...BILL,
      opening_balance: "-100.00",
      total_before_rounding: null,
      card_totals: { totals: ["-123.47"], left_out: ["100.00", "50.00"] },
      closing_balance: "-73.45",
      payments: [...paid, ...BILL.payments],
    };
    const PRINTED = {
      ...{ ...ROUNDED_BILL, opening: "-100.00", beforeRounding: undefined, closing: "-73.45" },
      payments: [...paid.map(({ date, text, amount }) => [date, text, amount]), ...ROUNDED_BILL.payments],
    };

    it("is imported with the rounding as a payment, without a question", async () => {
      expect(await bring("bill", TOTALS, statement({ ...PRINTED, cardTotal: "-123.47" }))).toMatchObject({
        status: "filed",
      });
      const added = await local.db.select({ amount: payments.amount }).from(payments).orderBy(payments.position);
      expect(added.map(({ amount }) => amount)).toEqual(["100.00", "50.00", "-45.60", "-77.87", "0.02"]);
      expect((await toCheck("anna")).questions.map(({ kind }) => kind)).toEqual(["new_account"]);
    });

    it("is read again if the card's total isn't printed", async () => {
      expect(await bring("bill", TOTALS, statement(PRINTED))).toMatchObject({ status: "read_again" });
    });
  });

  const one = { payments: [{ ...shop, amount: "-123.47" }] };
  it.each([
    ["the total before rounding isn't printed", BILL, { beforeRounding: undefined }],
    [
      "it is printed only as a payment",
      { ...BILL, ...one },
      { beforeRounding: undefined, payments: [["2026-11-05", "Corner Shop", "-123.47"]] },
    ],
    [
      "the rounded total is printed only as a payment",
      { ...BILL, payments: ["-123.45", "-0.02"].map((amount) => ({ ...shop, amount })) },
      {
        payments: [
          ["2026-11-05", "Corner Shop", "-123.45"],
          ["2026-11-05", "Corner Shop", "-0.02"],
        ],
        beforeRounding: undefined,
        closing: "-123.47",
      },
    ],
  ])("is read again if %s", async (_what, reading, printed) => {
    const document = statement({ ...ROUNDED_BILL, ...printed });
    expect(await bring("bill", reading, document)).toMatchObject({ status: "read_again" });
    expect(await stored()).toEqual({ accounts: 0, statements: 0, payments: 0 });
  });
});

describe("a statement that doesn't print everything", () => {
  const QUIET: typeof NOVEMBER = {
    ...{ ...NOVEMBER, period_start: null, opening_balance: null, closing_balance: "4404.90", payments: [] },
    period_end: "2026-12-31",
  };
  const quiet = (day: string, amount = "4'404.90") =>
    statement({ period: `until ${day}`, opening: "no payments", payments: [], closing: amount });
  const periods = () =>
    local.db
      .select({ firstDay: statements.firstDay, lastDay: statements.lastDay, opening: statements.opening })
      .from(statements)
      .orderBy(statements.lastDay, statements.firstDay);
  const questions = async () => (await toCheck("anna")).questions.map(({ kind }) => kind);

  it("is for the month it ends, if it has no payments, and nobody is asked", async () => {
    await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
    expect(await bring("quiet", QUIET, quiet("2026-12-31"))).toMatchObject({ status: "filed" });
    expect((await periods())[1]).toEqual({ firstDay: "2026-12-01", lastDay: "2026-12-31", opening: "4404.90" });
    expect(await questions()).toEqual(["new_account"]);
    expect(await bring("again", QUIET, quiet("2026-12-31 (copy)"))).toMatchObject({ status: "duplicate" });
  });

  it("starts after the statement before, also in the middle of a month", async () => {
    await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
    await bring(
      "part",
      { ...QUIET, period_start: "2026-12-01", period_end: "2026-12-04", opening_balance: "4404.90" },
      quiet("2026-12-04"),
    );
    expect(await bring("rest", QUIET, quiet("2026-12-31"))).toMatchObject({
      name: "2026-12-31 Musterbank Checking account 1234 CHF Account statement from 2026-12-05.pdf",
    });
    expect(await questions()).toEqual(["new_account"]);
  });

  it("is asked about if it has payments but no opening balance", async () => {
    const document = statement({ opening: "" });
    expect(await bring("good", { ...NOVEMBER, opening_balance: null }, document)).toMatchObject({ status: "filed" });
    expect((await periods())[0]?.opening).toBe("1000.00");
    expect((await questions()).sort()).toEqual(["new_account", "unproven"]);
  });

  it("waits if the opening balance worked out isn't that of the statement before", async () => {
    await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
    const other = { ...QUIET, closing_balance: "4400.00" };
    expect(await bring("other", other, quiet("2026-12-31", "4'400.00"))).toMatchObject({ status: "pending" });
  });

  it("is for one day if it has no period, which a later statement for the month can include", async () => {
    const day = { ...QUIET, period_end: "2026-11-12", opening_balance: "4450.50", closing_balance: "4450.50" };
    await bring(
      "day",
      day,
      statement({ period: "2026-11-12", opening: "4'450.50", payments: [], closing: "4'450.50" }),
    );
    expect(await periods()).toEqual([{ firstDay: "2026-11-12", lastDay: "2026-11-12", opening: "4450.50" }]);
    expect(await bring("good", NOVEMBER, DOCUMENTS["good.pdf"])).toMatchObject({ status: "filed" });
    expect(await questions()).toEqual(["new_account"]);
  });

  it("makes a statement for the month wait if its balance that day is another", async () => {
    const day = { ...QUIET, period_end: "2026-11-12", opening_balance: "4450.00", closing_balance: "4450.00" };
    await bring(
      "day",
      day,
      statement({ period: "2026-11-12", opening: "4'450.00", payments: [], closing: "4'450.00" }),
    );
    expect(await bring("good", NOVEMBER, DOCUMENTS["good.pdf"])).toMatchObject({ status: "pending" });
  });
});

describe("what doesn't count", () => {
  const nothingNew = { accounts: 1, statements: 1, payments: 3 };
  beforeEach(() => bring("good", NOVEMBER, DOCUMENTS["good.pdf"]));

  it("the same file again, or the same period in another file", async () => {
    const duplicate = (id: string) => ({ status: "duplicate", name: `${id}.pdf`, folder: "Duplicates" });
    expect(await bring("copy", NOVEMBER, DOCUMENTS["copy-of-good.pdf"])).toEqual(duplicate("copy"));
    // Also when it is read differently the second time.
    expect(await bring("euro", { ...NOVEMBER, currency: "EUR" }, DOCUMENTS["good.pdf"])).toEqual(duplicate("euro"));
    const printedAgain = statement({ period: "November 2026" });
    expect(await bring("again", NOVEMBER, printedAgain)).toEqual(duplicate("again"));
    expect(await stored()).toEqual(nothingNew);
  });

  it("a balance that doesn't go on from the month before, without telling Claude why", async () => {
    const reading = { ...DECEMBER, opening_balance: "4500.00", closing_balance: "2700.00" };
    const document = statement({
      opening: "4'500.00",
      payments: [["2026-12-12", "Rent Sample Street", "-1'800.00"]],
      closing: "2'700.00",
    });
    expect(await bring("wrong", reading, document)).toEqual({
      status: "pending",
      name: "wrong.pdf",
      folder: "Pending",
    });
    expect(await pendingReasons()).toEqual(["does_not_continue"]);
    expect(await stored()).toEqual(nothingNew);
  });

  it("a period that Pica has in part", async () => {
    await bring("longer", { ...NOVEMBER, period_start: "2026-10-01" }, statement({ period: "longer" }));
    expect(await pendingReasons()).toEqual(["overlaps"]);
    expect(await stored()).toEqual(nothingNew);
  });
});

describe("a reading that its document doesn't prove", () => {
  const NOT_PRINTED = "1 of the amounts aren't printed in the document, or not as often as in the reading.";
  it.each([
    ["amount", NOVEMBER, DOCUMENTS["does-not-add-up.pdf"], NOT_PRINTED],
    [
      "payments that cancel each other out, printed once",
      {
        ...NOVEMBER,
        payments: [
          ...NOVEMBER.payments,
          { date: "2026-11-21", amount: "45.60", text: "Invented", payee: null, category: null },
          { date: "2026-11-21", amount: "-45.60", text: "Invented", payee: null, category: null },
        ],
      },
      DOCUMENTS["good.pdf"],
      NOT_PRINTED,
    ],
    [
      "account number",
      { ...NOVEMBER, account_numbers: ["CH00 0000 0000 0000 0999 4"] },
      DOCUMENTS["good.pdf"],
      "The account number isn't printed in the document like this.",
    ],
    [
      "last digits that are only part of another number",
      { ...NOVEMBER, account_numbers: [], account_last_digits: "1234" },
      statement({ number: "51234" }),
      "The account number isn't printed in the document like this.",
    ],
  ])("is read again: %s", async (_what, reading, document, problem) => {
    expect(await bring("one", reading, document)).toEqual({ status: "read_again", problems: [problem] });
    expect(await stored()).toEqual({ accounts: 0, statements: 0, payments: 0 });
    expect(await local.db.$count(documents)).toBe(0);
  });

  it("gets no ticket if it doesn't add up", async () => {
    const answer = await call("submit_reading", { file: file("one"), ...NOVEMBER, closing_balance: "4904.90" });
    expect(answer).toEqual({
      status: "read_again",
      problems: ["The opening balance and the payments don't add up to the closing balance."],
    });
  });

  it.each(["scan", "locked", "broken"] as const)("waits for a person: %s.pdf", async (name) => {
    expect(await bring(name, NOVEMBER, DOCUMENTS[`${name}.pdf`])).toMatchObject({ status: "pending" });
    expect(await pendingReasons()).toEqual([name === "broken" ? "unreadable" : name]);
  });
});

describe("a balance that Pica can't be sure of", () => {
  const kinds = async () => (await toCheck("anna")).questions.map(({ kind }) => kind).sort();
  const nothing = { opening_balance: "1000.00", closing_balance: "1000.00", payments: [] };

  it.each([
    ["another year", { ...NOVEMBER, period_start: "2025-11-01", period_end: "2025-11-30" }],
    ["no payments, though the document has some", { ...NOVEMBER, ...nothing }],
    [
      "zero, though the document doesn't say so",
      { ...NOVEMBER, ...nothing, opening_balance: "0.00", closing_balance: "0.00" },
    ],
  ])("counts, but somebody is asked: %s", async (_what, reading) => {
    const payments = reading.payments.map((payment) => ({ ...payment, date: reading.period_start ?? "" }));
    expect(await bring("one", { ...reading, payments }, DOCUMENTS["good.pdf"])).toMatchObject({ status: "filed" });
    expect(await kinds()).toEqual(["new_account", "unproven"]);
  });

  it("is asked about after a gap, until the statement in between is there", async () => {
    vi.setSystemTime("2027-02-10");
    await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
    const january = { ...DECEMBER, period_start: "2027-01-01", period_end: "2027-01-31" };
    const payments = [
      { date: "2027-01-12", amount: "-1800.00", text: "Rent Sample Street", payee: null, category: null },
    ];
    const balances = { opening_balance: "2604.90", closing_balance: "804.90" };
    const printed = statement({
      period: "2027-01-01 to 2027-01-31",
      opening: "2'604.90",
      payments: [["2027-01-12", "Rent Sample Street", "-1'800.00"]],
      closing: "804.90",
    });
    await bring("january", { ...january, ...balances, payments }, printed);
    // December is listed as missing, so that is enough, until somebody says that it doesn't exist.
    expect(await kinds()).toEqual(["new_account"]);
    const [account] = await local.db.select({ id: accounts.id }).from(accounts);
    await local.db
      .insert(absences)
      .values({ accountId: account?.id ?? "", firstDay: "2026-12-01", lastDay: "2026-12-31" });
    expect(await kinds()).toEqual(["gap_before", "new_account"]);
    const { questions } = await toCheck("anna");
    expect(questions.find(({ kind }) => kind === "gap_before")).toMatchObject({
      before: { lastDay: "2026-11-30" },
      after: null,
    });
    expect(questions.find(({ kind }) => kind === "new_account")).toMatchObject({
      before: null,
      after: { lastDay: "2027-01-31", closing: "804.90" },
    });
    await bring("december", DECEMBER, DOCUMENTS["december.pdf"]);
    expect(await kinds()).toEqual(["new_account"]);
  });

  it("isn't asked about when an older statement comes later", async () => {
    await bring("december", DECEMBER, DOCUMENTS["december.pdf"]);
    await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
    expect(await kinds()).toEqual(["new_account"]);
  });

  it.each([true, false])("is settled by anybody in the family, right: %s", async (isRight) => {
    await bring("good", { ...NOVEMBER, ...nothing }, DOCUMENTS["good.pdf"]);
    const question = (await toCheck("anna")).questions.find(({ kind }) => kind === "unproven");
    const answerIt = async (body: object) => {
      signIn("beat");
      const request = new Request("https://pica.example/api", {
        method: "PATCH",
        headers: { origin: "https://pica.example" },
        body: JSON.stringify(body),
      });
      return (await answerFlag(request, { params: Promise.resolve({ id: question?.id ?? "" }) })).status;
    };
    expect(await answerIt({ isSameAccount: true })).toBe(404);
    expect(await answerIt({ isRight })).toBe(200);
    expect(await answerIt({ isRight })).toBe(404);
    expect((await stored()).statements).toBe(isRight ? 1 : 0);
    expect(await kinds()).not.toContain("unproven");
  });
});

describe("a stolen key", () => {
  it("can't try balances for long", async () => {
    await call("set_aside", { file: file("photo"), reason: "not_a_pdf" });
    const [document] = await local.db.select({ id: documents.id }).from(documents);
    const misfit = { documentId: document?.id ?? "", event: "pending", reason: "does_not_continue" } as const;
    const log = (hoursAgo: number, count: number) =>
      local.db
        .insert(importLog)
        .values(
          Array.from({ length: count }, () => ({ ...misfit, createdAt: new Date(Date.now() - hoursAgo * 3_600_000) })),
        );
    const submit = async () => (await call("submit_reading", { file: file("good"), ...NOVEMBER })).status;
    await log(25, 30);
    await log(1, 19);
    const { ticket, status } = await call("submit_reading", { file: file("good"), ...NOVEMBER });
    expect(status).toBe("upload");
    await log(1, 1);
    expect(await submit()).toBe("stop");
    expect(await (await send(ticket, DOCUMENTS["good.pdf"])).json()).toMatchObject({ status: "stop" });
    expect((await stored()).statements).toBe(0);
  });

  it("can't send requests without end", async () => {
    expect(await isUnderImportLimit(false)).toBe(true);
    await local.db.update(rateLimits).set({ count: 2999 });
    expect(await isUnderImportLimit(false)).toBe(true);
    expect(await isUnderImportLimit(false)).toBe(false);
    vi.setSystemTime(Date.now() + 86_400_001);
    expect(await isUnderImportLimit(false)).toBe(true);
  });
});

it("keeps no full number from a file's or holder's name, and no reading whose document never came", async () => {
  const named = { id: file("a").id, name: "Auszug CH00 0000 0000 0000 0123 4.pdf" };
  const aside = await call("set_aside", { file: named, reason: "scan" });
  expect(aside.name).toBe(named.name);
  const savedName = async () => (await local.db.select({ name: documents.name }).from(documents))[0]?.name;
  expect(await savedName()).toBe("Auszug …1234.pdf");
  expect(await confirmMove({ file: named, folder: aside.folder })).toBe("done");
  expect(await savedName()).toBe("Auszug …1234.pdf");

  await call("submit_reading", { file: file("good"), ...NOVEMBER, holder_name: "Anna Muster 1111.2222.3333" });
  const [upload] = await local.db.select({ statement: uploads.statement }).from(uploads);
  expect(upload?.statement[0]).toMatchObject({ printedName: "Anna Muster …3333" });
  vi.setSystemTime(Date.now() + 11 * 60_000);
  await call("check_inbox", { files: [] });
  expect(await local.db.$count(uploads)).toBe(0);
});

describe("a ticket", () => {
  it("works once, for ten minutes, and can't be made up", async () => {
    const submit = async (id: string) => (await call("submit_reading", { file: file(id), ...NOVEMBER })).ticket;
    const ticket = await submit("one");
    expect((await send(`${ticket}x`, DOCUMENTS["good.pdf"])).status).toBe(401);
    expect((await send(ticket, DOCUMENTS["good.pdf"])).status).toBe(200);
    expect((await send(ticket, DOCUMENTS["good.pdf"])).status).toBe(401);

    const late = await submit("two");
    await local.db.update(uploads).set({ expiresAt: new Date(Date.now() - 1) });
    expect((await send(late, DOCUMENTS["good.pdf"])).status).toBe(401);
  });

  it("does nothing while the import is off", async () => {
    const { ticket } = await call("submit_reading", { file: file("one"), ...NOVEMBER });
    vi.stubEnv("IMPORT_KEY_HASH", "");
    expect((await send(ticket, DOCUMENTS["good.pdf"])).status).toBe(401);
  });
});

describe("the inbox", () => {
  const check = async (...ids: string[]) => (await call("check_inbox", { files: ids.map(file) })).files;

  it("is only read where needed: what is imported but not moved yet gets its folder again", async () => {
    await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
    await bring("copy", NOVEMBER, DOCUMENTS["copy-of-good.pdf"]);
    await call("set_aside", { file: file("photo"), reason: "not_a_pdf" });
    expect(await check("good", "copy", "photo", "new")).toEqual([
      { id: file("good").id, ...FILED },
      { id: file("copy").id, status: "duplicate", name: "copy.pdf", folder: "Duplicates" },
      // Somebody put the photo back.
    ]);
    // Submitting it again changes nothing either.
    expect(await bring("good", NOVEMBER, DOCUMENTS["good.pdf"])).toEqual(FILED);
    expect(await call("set_aside", { file: file("good"), reason: "scan" })).toEqual(FILED);
    expect((await stored()).statements).toBe(1);
  });

  it("imports a file that waited, once it can be read", async () => {
    await call("set_aside", { file: file("good"), reason: "locked" });
    expect(await bring("good", NOVEMBER, DOCUMENTS["good.pdf"])).toEqual(FILED);
    const log = await local.db.select({ event: importLog.event, reason: importLog.reason }).from(importLog);
    expect(log).toEqual([
      { event: "pending", reason: "locked" },
      { event: "filed", reason: null },
    ]);
  });

  it("notes a move only when the file is where it belongs", async () => {
    await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
    const { id } = file("good");
    const confirm = (name: string, folder: string, of = id) => confirmMove({ file: { id: of, name }, folder });
    expect(await confirm("good.pdf", FILED.folder)).toEqual(FILED);
    expect(await confirm(FILED.name, "Elsewhere")).toEqual(FILED);
    expect(await confirm(FILED.name, FILED.folder)).toBe("done");
    expect(await confirm(FILED.name, FILED.folder)).toBe("done");
    expect(await confirm("x.pdf", "x", "file:///drive/unknown")).toEqual({ status: "unknown_file" });
    const [document] = await local.db.select({ name: documents.name, folder: documents.folder }).from(documents);
    expect(document).toEqual({ name: FILED.name, folder: FILED.folder });
    expect((await local.db.select({ event: importLog.event }).from(importLog)).map(({ event }) => event)).toEqual([
      "filed",
      "moved",
    ]);
  });

  it("lets a file aside have another name, if its own was taken", async () => {
    await call("set_aside", { file: file("photo"), reason: "not_a_pdf" });
    const moved = { file: { ...file("photo"), name: "photo (2).pdf" }, folder: "Pending" };
    expect(await confirmMove(moved)).toBe("done");
  });
});

describe("a document without figures", () => {
  const TERMS = {
    kind: "terms",
    title: "AGB",
    sender: "Musterbank",
    is_bank: true,
    date: "2026-03-01",
    account_number: null,
    currency: null,
  };
  const PLACE = {
    status: "filed",
    name: "2026-03-01 Musterbank AGB.pdf",
    folder: "Banks/Musterbank/Documents/2026",
  };
  const filing = (id: string, values: object = {}) => call("file_document", { file: file(id), ...TERMS, ...values });

  it("is filed, adds no figure, and stays what it is", async () => {
    expect(await filing("terms")).toEqual(PLACE);
    expect(await filing("terms", { title: "Other" })).toEqual(PLACE);
    expect((await call("check_inbox", { files: [file("terms")] })).files).toEqual([{ id: file("terms").id, ...PLACE }]);
    expect(await stored()).toEqual({ accounts: 0, statements: 0, payments: 0 });
  });

  it("goes next to its account, if Pica has one with that number", async () => {
    const about = { account_number: SAMPLE_NUMBER, currency: "CHF" };
    expect((await filing("before", about)).folder).toBe(PLACE.folder);
    await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
    expect((await filing("costs", about)).folder).toBe("Banks/Musterbank/Checking account 1234 CHF/Documents/2026");
    expect((await filing("dollars", { ...about, currency: "USD" })).folder).toBe(PLACE.folder);
  });

  it.each([
    ["trade", PLACE.folder],
    ["dividend", PLACE.folder],
    ["property", "Properties/2026"],
    ["rental_contract", "Properties/2026"],
  ])("keeps its kind, such as %s, to be found again", async (kind, folder) => {
    expect((await filing(kind, { kind })).folder).toBe(folder);
    expect(await allDocuments("anna")).toMatchObject([{ kind, status: "filed" }]);
  });

  it("may get a number if its name is taken, a statement may not", async () => {
    await filing("terms");
    const { id } = file("terms");
    const confirm = (name: string) => confirmMove({ file: { id, name }, folder: PLACE.folder });
    expect(await confirm("2026-03-01 Musterbank Other.pdf")).toEqual(PLACE);
    expect(await confirm("2026-03-01 Musterbank AGB (2).pdf")).toBe("done");
    await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
    const numbered = { id: file("good").id, name: FILED.name.replace(".pdf", " (2).pdf") };
    expect(await confirmMove({ file: numbered, folder: FILED.folder })).toEqual(FILED);
  });

  it("takes over the name it got in OneDrive, and keeps it when it comes back", async () => {
    await filing("terms");
    const report = (name: string, id = "terms") => call("report_names", { files: [{ ...file(id), name }] });
    const name = "2026-03-01 Musterbank AGB Anna.pdf";
    expect(await report(name)).toEqual({ status: "done" });
    await report(name);
    const [document] = await allDocuments("anna");
    expect(document).toMatchObject({ name });
    expect((await documentWithLog("anna", document?.id ?? ""))?.log.map(({ event }) => event)).toEqual([
      "renamed",
      "filed",
    ]);
    expect((await call("check_inbox", { files: [file("terms")] })).files).toMatchObject([{ ...PLACE, name }]);
  });

  it("keeps its name if the new one has another day, and says nothing about files it doesn't know", async () => {
    await filing("terms");
    await confirmMove({ file: { ...file("terms"), name: PLACE.name }, folder: PLACE.folder });
    const files = [{ ...file("terms"), name: "AGB.pdf" }, file("unknown")];
    expect(await call("report_names", { files })).toEqual({ status: "done" });
    expect(await allDocuments("anna")).toMatchObject([{ name: PLACE.name }]);
  });

  it("is the only kind that does: a statement's name stays Pica's", async () => {
    await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
    await call("report_names", { files: [{ ...file("good"), name: "2026-11-30 Anna.pdf" }] });
    expect((await call("check_inbox", { files: [file("good")] })).files).toMatchObject([FILED]);
  });

  it("is listed by the day it is about, whenever it came", async () => {
    await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
    await filing("terms");
    await call("set_aside", { file: file("held"), reason: "not_a_statement" });
    expect((await allDocuments("anna")).map(({ day }) => day)).toEqual(["2026-11-30", "2026-03-01", null]);
  });

  it("can have waited before, and is listed with what happened to it", async () => {
    await call("set_aside", { file: file("terms"), reason: "not_a_statement" });
    await filing("terms");
    await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
    const [statement, terms] = await allDocuments("anna");
    expect(statement).toMatchObject({ kind: null, status: "filed" });
    expect(terms).toMatchObject({ kind: "terms", status: "filed" });
    const found = await documentWithLog("anna", terms?.id ?? "");
    expect(found).toMatchObject({ reason: null, statements: [], onedriveId: file("terms").id });
    expect(found?.log).toMatchObject([{ event: "filed" }, { event: "pending", reason: "not_a_statement" }]);
    expect((await documentWithLog("anna", statement?.id ?? ""))?.statements).toHaveLength(1);
    expect(await allDocuments("nobody")).toEqual([]);
    expect(await documentWithLog("nobody", terms?.id ?? "")).toBeNull();
  });
});

describe("what somebody decides afterwards", () => {
  beforeEach(async () => {
    await local.db.insert(users).values({ id: "beat", name: "Beat", recoveryCodeHash: "y" });
  });
  type Route = typeof changeDocument;
  async function patch(route: Route, id: string, body: unknown, userId = "anna") {
    signIn(userId);
    const request = new Request("https://pica.example/api/x", {
      method: "PATCH",
      headers: { origin: "https://pica.example" },
      body: JSON.stringify(body),
    });
    return (await route(request, { params: Promise.resolve({ id }) })).status;
  }
  const documentOf = async (id: string) => {
    const [document] = await local.db
      .select()
      .from(documents)
      .where(eq(documents.onedriveId, file(id).id));
    return { id: document?.id ?? "" };
  };
  const questions = async (userId = "anna") => (await toCheck(userId)).questions;

  it("is asked with what the bank printed, and shown to the whole family", async () => {
    await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
    for (const userId of ["anna", "beat"]) {
      expect(await questions(userId)).toMatchObject([
        { kind: "new_account", printedName: "Anna Muster", holderId: null, account: { lastDigits: "1234" } },
      ]);
    }
    expect(await toCheck("nobody")).toEqual({ questions: [], tradeQuestions: [], waiting: [], missing: [] });
    expect(await lastImport("anna")).toBeInstanceOf(Date);
  });

  it("can be whose a new account is, which is asked once", async () => {
    await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
    const [question] = await questions();
    const id = question?.id ?? "";
    expect(await patch(answerFlag, id, { holder: "nobody" })).toBe(404);
    expect(await patch(answerFlag, id, { isSameAccount: true })).toBe(404);
    expect(await questions()).toHaveLength(1);
    expect(await patch(answerFlag, id, { holder: "beat" })).toBe(200);
    expect(await questions()).toEqual([]);
    expect(await local.db.$count(accounts, eq(accounts.holderId, "beat"))).toBe(1);
    expect(await patch(answerFlag, id, { holder: "anna" })).toBe(404);
  });

  it("can leave a holder open", async () => {
    await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
    const [question] = await questions();
    expect(await patch(answerFlag, question?.id ?? "", { holder: null })).toBe(200);
    expect(await questions()).toEqual([]);
    expect(await local.db.$count(accounts, eq(accounts.holderId, "anna"))).toBe(0);
  });

  it("takes an import back with everything in it, and lets the file be imported again", async () => {
    await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
    const { id } = await documentOf("good");
    expect(await patch(changeDocument, id, { status: "undone" }, "beat")).toBe(403);
    expect(await patch(changeDocument, id, { status: "closed" })).toBe(404);
    expect((await stored()).statements).toBe(1);

    expect(await patch(changeDocument, id, { status: "undone" })).toBe(200);
    expect(await stored()).toEqual({ accounts: 1, statements: 0, payments: 0 });
    expect(await questions()).toEqual([]);
    expect(await patch(changeDocument, id, { status: "undone" })).toBe(404);

    expect((await call("check_inbox", { files: [file("good")] })).read).toBe(1);
    expect(await bring("good", NOVEMBER, DOCUMENTS["good.pdf"])).toEqual(FILED);
    expect(await stored()).toEqual({ accounts: 1, statements: 1, payments: 3 });
    expect((await local.db.select({ event: importLog.event }).from(importLog)).map(({ event }) => event)).toEqual([
      "filed",
      "undone",
      "filed",
    ]);
  });

  it("asks only once about a file that is read differently after an undo", async () => {
    await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
    expect(await patch(changeDocument, (await documentOf("good")).id, { status: "undone" })).toBe(200);
    const number = "CH00 0000 0000 0000 8888 8";
    await bring("good", { ...NOVEMBER, account_numbers: [number] }, statement({ number }));
    expect(await questions()).toMatchObject([{ kind: "new_account", account: { lastDigits: "8888" } }]);
  });

  describe("about an unknown number next to a known one", () => {
    const savings = "CH00 0000 0000 0000 7777 7";
    const values = { opening: "0.00", payments: [["2027-01-12", "Deposit", "500.00"]], closing: "500.00" };
    const reading = {
      ...DECEMBER,
      account_type: "savings" as const,
      period_start: "2027-01-01",
      period_end: "2027-01-31",
      opening_balance: "0.00",
      closing_balance: "500.00",
      payments: [{ date: "2027-01-12", amount: "500.00", text: "Deposit", payee: null, category: null }],
    };
    /** As if Claude had taken the number of the everyday account, printed too, for one of the savings account's. */
    const MIXED = { ...reading, account_numbers: [savings, SAMPLE_NUMBER] };
    const document = statement({ number: `${savings}, paid from ${SAMPLE_NUMBER}`, ...values });
    const numbersLeft = () => local.db.$count(accountNumbers);
    // A month is missing in between, or its balance would have to go on from the other.
    beforeEach(async () => {
      vi.setSystemTime("2027-03-10");
      await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
      await bring("savings", MIXED, document);
    });

    it("names the new account after its own number, also if that isn't read first", async () => {
      await patch(changeDocument, (await documentOf("savings")).id, { status: "undone" });
      const swapped = { ...MIXED, account_numbers: [SAMPLE_NUMBER, savings] };
      await bring("savings", swapped, document);
      const question = (await questions()).find(({ kind }) => kind === "new_number");
      await patch(answerFlag, question?.id ?? "", { isSameAccount: false });
      expect((await bring("savings", swapped, document)).folder).toContain("Savings account 7777");
    });

    it("asks, and keeps them apart if it is another account's, however it is read then", async () => {
      const question = (await questions()).find(({ kind }) => kind === "new_number");
      expect(question).toBeDefined();
      expect(await patch(answerFlag, question?.id ?? "", { isSameAccount: false })).toBe(200);
      expect(await numbersLeft()).toBe(1);
      await bring("savings", MIXED, document);
      expect(await stored()).toMatchObject({ accounts: 2, statements: 2 });
      const byAccount = await local.db.select({ numbers: statements.numbers }).from(statements);
      expect(byAccount.map(({ numbers }) => numbers.length)).toEqual([1, 1]);
    });

    it("forgets the number if the import is taken back, so that a better reading goes right", async () => {
      expect(await patch(changeDocument, (await documentOf("savings")).id, { status: "undone" })).toBe(200);
      expect(await numbersLeft()).toBe(1);
      await bring("savings", { ...MIXED, account_numbers: [savings] }, document);
      expect(await stored()).toMatchObject({ accounts: 2, statements: 2 });
    });

    it("keeps the number as long as another statement prints it", async () => {
      const february = {
        ...reading,
        period_start: "2027-02-01",
        period_end: "2027-02-28",
        opening_balance: "500.00",
        closing_balance: "1000.00",
        payments: [{ date: "2027-02-12", amount: "500.00", text: "Deposit", payee: null, category: null }],
        account_numbers: [savings],
      };
      const payments = [["2027-02-12", "Deposit", "500.00"]];
      await bring(
        "february",
        february,
        statement({ number: savings, opening: "500.00", payments, closing: "1'000.00" }),
      );
      expect((await stored()).statements).toBe(3);
      await patch(changeDocument, (await documentOf("savings")).id, { status: "undone" });
      expect(await numbersLeft()).toBe(2);
      await patch(changeDocument, (await documentOf("february")).id, { status: "undone" });
      expect(await numbersLeft()).toBe(1);
    });
  });

  describe("about a new account whose first statement prints another account's number too", () => {
    const savings = "CH00 0000 0000 0000 7777 7";
    const SAVINGS = {
      ...NOVEMBER,
      account_numbers: [savings, SAMPLE_NUMBER],
      account_type: "savings" as const,
      period_start: "2026-10-01",
      period_end: "2026-10-31",
      opening_balance: "0.00",
      closing_balance: "500.00",
      payments: [{ date: "2026-10-12", amount: "500.00", text: "Deposit", payee: null, category: null }],
    };
    const printed = { opening: "0.00", payments: [["2026-10-12", "Deposit", "500.00"]], closing: "500.00" };
    const document = statement({ number: `${savings}, paid from ${SAMPLE_NUMBER}`, ...printed });
    const idOf = async (id: string) => (await documentOf(id)).id;
    const undo = async (id: string) => patch(changeDocument, await idOf(id), { status: "undone" });
    const everyday = () => bring("december", DECEMBER, DOCUMENTS["december.pdf"]);

    it("doesn't ask about a number that is read twice", async () => {
      const twice = [SAMPLE_NUMBER, SAMPLE_NUMBER.replaceAll(" ", "")];
      await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
      await bring("december", { ...DECEMBER, account_numbers: twice }, DOCUMENTS["december.pdf"]);
      expect((await questions()).map(({ kind }) => kind)).toEqual(["new_account"]);
    });

    it("keeps the other account apart", async () => {
      expect((await bring("savings", SAVINGS, document)).folder).toContain("Savings account 7777");
      expect((await everyday()).folder).toContain("Checking account 1234");
      expect(await stored()).toMatchObject({ accounts: 2, statements: 2 });
    });

    it.each([
      ["savings", "december"],
      ["december", "savings"],
    ])("still does after %s and then %s are taken back", async (first, second) => {
      // Somebody said at first that both numbers are one account's.
      await bring("savings", SAVINGS, document);
      const [account] = await local.db.select({ id: accounts.id }).from(accounts);
      const { fingerprint } = markOf(SAMPLE_NUMBER, "CHF");
      const documentId = await idOf("savings");
      await local.db.insert(accountNumbers).values({ fingerprint, accountId: account?.id ?? "", documentId });
      await local.db.update(statements).set({ numbers: [markOf(savings, "CHF").fingerprint, fingerprint] });
      expect((await everyday()).folder).toContain("Savings account 7777");

      expect(await undo(first)).toBe(200);
      expect(await undo(second)).toBe(200);
      expect(await local.db.$count(accountNumbers)).toBe(0);
      expect((await everyday()).folder).toContain("Checking account 1234");
      expect((await bring("savings", { ...SAVINGS, account_numbers: [savings] }, document)).folder).toContain(
        "Savings account 7777",
      );
      expect((await questions()).map(({ kind }) => kind)).not.toContain("new_number");
      expect(await stored()).toMatchObject({ accounts: 2, statements: 2 });
    });
  });

  describe("about a number Pica doesn't know", () => {
    const number = "CH00 0000 0000 0000 7777 7";
    const december = { ...DECEMBER, account_numbers: [number] };
    const document = statement({
      number,
      opening: "4'404.90",
      payments: [["2026-12-12", "Rent Sample Street", "-1'800.00"]],
      closing: "2'604.90",
    });
    beforeEach(async () => {
      await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
      await bring("december", december, document);
    });
    const aboutNumber = async () => (await questions()).find(({ kind }) => kind === "new_number")?.id ?? "";

    it("asks with its last digits and the statement it is on", async () => {
      const question = (await questions()).find(({ kind }) => kind === "new_number");
      const [statement] = await local.db
        .select({ id: statements.id })
        .from(statements)
        .where(eq(statements.lastDay, "2026-12-31"));
      expect(question).toMatchObject({ newDigits: ["7777"], statementId: statement?.id });
      expect(question?.document.onedriveId).toBe(file("december").id);
    });

    it("keeps it if it is the same account", async () => {
      expect(await patch(answerFlag, await aboutNumber(), { isSameAccount: true }, "beat")).toBe(200);
      expect(await local.db.$count(accountNumbers)).toBe(2);
      expect((await stored()).statements).toBe(2);
    });

    it("gives the statement an account of its own if it isn't", async () => {
      expect(await patch(answerFlag, await aboutNumber(), { isSameAccount: false }, "beat")).toBe(200);
      // The change history names who answered, though Postgres sees the owner, and nothing of the imports.
      const noted = await local.db.select().from(changeLog);
      expect(noted.map(({ userId, table, after }) => [userId, table, after])).toEqual([
        ["beat", "flags", { answer: "other_account" }],
        ["beat", "documents", { status: "undone" }],
      ]);
      expect(await local.db.$count(accountNumbers)).toBe(1);
      expect(await stored()).toMatchObject({ accounts: 1, statements: 1 });
      const again = await bring("december", december, document);
      expect(again.folder).toBe("Banks/Musterbank/Checking account 7777 CHF/2026");
      expect(await stored()).toMatchObject({ accounts: 2, statements: 2 });
    });

    /** Another statement with the same new number, which is taken for the same account without asking. */
    const bringJanuary = async () => {
      vi.setSystemTime("2027-02-10");
      const january = {
        ...december,
        period_start: "2027-01-01",
        period_end: "2027-01-31",
        opening_balance: "2604.90",
        closing_balance: "2604.90",
        payments: [],
      };
      const printed = statement({
        number,
        period: "2027-01-01 to 2027-01-31",
        opening: "2'604.90",
        payments: [],
        closing: "2'604.90",
      });
      return bring("january", january, printed);
    };
    const days = (periods?: { firstDay: string }[]) => periods?.map(({ firstDay }) => firstDay);

    it("takes what came with the number since along, also before somebody answers", async () => {
      await bringJanuary();
      const question = (await questions()).find(({ kind }) => kind === "new_number");
      expect(days(question?.others)).toEqual(["2027-01-01"]);
      expect(await patch(answerFlag, question?.id ?? "", { isSameAccount: false }, "beat")).toBe(200);
      expect(await stored()).toMatchObject({ accounts: 1, statements: 1 });
      await bringJanuary();
      await bring("december", december, document);
      expect(await stored()).toMatchObject({ accounts: 2, statements: 3 });
    });

    it("can be corrected by the owner after a wrong yes", async () => {
      const id = await aboutNumber();
      expect(await patch(answerFlag, id, { isSameAccount: true }, "beat")).toBe(200);
      await bringJanuary();
      const withNumber = async (firstDay: string) => {
        const [row] = await local.db.select().from(statements).where(eq(statements.firstDay, firstDay));
        return (await statementWithPayments("anna", row?.id ?? ""))?.newNumber;
      };
      expect(await withNumber("2026-11-01")).toBeNull();
      const correction = await withNumber("2027-01-01");
      expect(correction?.flagId).toBe(id);
      expect(days(correction?.statements)).toEqual(["2026-12-01", "2027-01-01"]);

      expect(await patch(answerFlag, id, { isSameAccount: false }, "beat")).toBe(404);
      expect((await stored()).statements).toBe(3);
      expect(await patch(answerFlag, id, { isSameAccount: false })).toBe(200);
      expect(await stored()).toMatchObject({ accounts: 1, statements: 1 });
      expect(await local.db.$count(accountNumbers)).toBe(1);
      expect(await patch(answerFlag, id, { isSameAccount: false })).toBe(404);

      expect((await bring("december", december, document)).folder).toBe(
        "Banks/Musterbank/Checking account 7777 CHF/2026",
      );
      expect((await bringJanuary()).folder).toBe("Banks/Musterbank/Checking account 7777 CHF/2027");
      expect(await stored()).toMatchObject({ accounts: 2, statements: 3 });
    });
  });

  it("closes a file that waited, until it is back in the inbox", async () => {
    await call("set_aside", { file: file("photo"), reason: "not_a_pdf" });
    const { id } = await documentOf("photo");
    expect((await toCheck("beat")).waiting).toMatchObject([{ id, name: "photo.pdf", reason: "not_a_pdf" }]);
    expect(await patch(changeDocument, id, { status: "undone" })).toBe(404);
    expect(await patch(changeDocument, id, { status: "closed" }, "beat")).toBe(200);
    expect((await toCheck("anna")).waiting).toEqual([]);
    await call("set_aside", { file: file("photo"), reason: "not_a_pdf" });
    expect((await toCheck("anna")).waiting).toHaveLength(1);
  });

  it("shows statements newest first, payments as printed, and what is missing in between", async () => {
    vi.setSystemTime("2027-02-10");
    await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
    const january = {
      ...DECEMBER,
      period_start: "2027-01-01",
      period_end: "2027-01-31",
      payments: [],
      closing_balance: "4404.90",
    };
    await bring("january", january, statement({ opening: "4'404.90", payments: [], closing: "4'404.90" }));
    const { missing } = await toCheck("anna", "2027-02-01");
    const december = { firstDay: "2026-12-01", lastDay: "2026-12-31", count: 1, isLast: false };
    expect(missing).toMatchObject([{ holder: null, ranges: [december] }]);
    const list = await statementsOf("beat", missing[0]?.account.id ?? "");
    expect(list.map(({ lastDay }) => lastDay)).toEqual(["2027-01-31", "2026-11-30"]);
    const november = await statementWithPayments("beat", list[1]?.id ?? "");
    expect(november?.payments.map(({ amount }) => amount)).toEqual(["5250.50", "-1800.00", "-45.60"]);
    expect(await statementWithPayments("beat", crypto.randomUUID())).toBeNull();
    expect(await statementWithPayments("nobody", list[1]?.id ?? "")).toBeNull();
  });

  it("misses what is due, until somebody says that it doesn't exist", async () => {
    await bring("good", NOVEMBER, DOCUMENTS["good.pdf"]);
    const [account] = await local.db.select({ id: accounts.id }).from(accounts);
    const id = account?.id ?? "";
    const missing = async () => (await toCheck("beat", "2027-02-25")).missing.flatMap(({ ranges }) => ranges);
    const request = (method: string, body?: unknown) =>
      new Request("https://pica.example/api", {
        method,
        headers: { origin: "https://pica.example" },
        body: JSON.stringify(body),
      });
    const note = async (body: unknown, userId = "anna", accountId = id) => {
      signIn(userId);
      return (await addAbsence(request("POST", body), { params: Promise.resolve({ id: accountId }) })).status;
    };
    expect(await missing()).toMatchObject([
      { firstDay: "2026-12-01", lastDay: "2027-01-31", count: 2, isLast: true, isOld: false },
    ]);

    const december = { firstDay: "2026-12-01", lastDay: "2026-12-31" };
    expect(await note(december, "anna", crypto.randomUUID())).toBe(404);
    for (const body of [null, {}, { firstDay: "2026-12-01" }, { firstDay: "2026-12-31", lastDay: "2026-12-01" }]) {
      expect(await note(body)).toBe(400);
    }
    expect(await note(december, "beat")).toBe(200);
    expect(await note(december)).toBe(200);
    expect(await missing()).toMatchObject([{ firstDay: "2027-01-01", count: 1 }]);
    expect(await note({ firstDay: "2027-01-01", lastDay: null })).toBe(200);
    expect(await missing()).toEqual([]);

    const { absences } = await missingOf("beat", id);
    expect(absences).toMatchObject([december, { firstDay: "2027-01-01", lastDay: null }]);
    const remove = async (absenceId: string, userId: string) => {
      signIn(userId);
      return (await removeAbsence(request("DELETE"), { params: Promise.resolve({ id: absenceId }) })).status;
    };
    expect(await remove(absences[1]?.id ?? "", "beat")).toBe(200);
    expect(await remove(absences[1]?.id ?? "", "anna")).toBe(404);
    expect(await missing()).toMatchObject([{ firstDay: "2027-01-01", count: 1 }]);
  });

  it("refuses anything else", async () => {
    const id = crypto.randomUUID();
    for (const body of [null, {}, { status: "filed" }, { status: "undone", x: 1 }]) {
      expect(await patch(changeDocument, id, body)).toBe(400);
    }
    for (const body of [null, {}, { holder: "" }, { holder: "anna", isSameAccount: true }]) {
      expect(await patch(answerFlag, id, body)).toBe(400);
    }
    expect(await patch(changeDocument, id, { status: "undone" })).toBe(404);
    expect(await patch(answerFlag, "x", { holder: null })).toBe(404);
  });
});

describe("the import as a whole", () => {
  it("has these tools and no other: none can show a figure", () => {
    expect([...tools.keys()]).toEqual([
      "find_inbox",
      "check_inbox",
      "open_protected",
      "send_files",
      "submit_reading",
      "submit_accounts",
      "submit_holdings",
      "submit_value",
      "submit_loan",
      "submit_loans",
      "submit_trades",
      "file_document",
      "set_aside",
      "confirm_move",
      "report_names",
      "send_again",
    ]);
  });

  it("says where the inbox is, or how to set it, and what to do with the tools of before", async () => {
    const answer = await call("find_inbox", {});
    expect(answer).toEqual({
      run: "import",
      message: expect.stringContaining("/import/setup"),
      steps: expect.stringContaining("check_inbox"),
    });
    expect(await call("check_inbox", { run: undefined, files: [file("good")] })).toEqual({
      status: "stop",
      message: expect.stringContaining("find_inbox"),
    });
  });

  it("adds nothing if one step fails", async () => {
    const { ticket } = await call("submit_reading", { file: file("good"), ...NOVEMBER });
    await local.client.exec("ALTER TABLE payments ADD CONSTRAINT stop CHECK (position < 1)");
    await expect(send(ticket, DOCUMENTS["good.pdf"])).rejects.toThrow(/^Database query failed \(23514\)$/);
    await local.client.exec("ALTER TABLE payments DROP CONSTRAINT stop");
    expect(await stored()).toEqual({ accounts: 0, statements: 0, payments: 0 });
    expect(await local.db.$count(documents)).toBe(0);
  });

  it("needs its key for account numbers, and somebody who owns this Pica", async () => {
    vi.stubEnv("ACCOUNT_NUMBER_KEY", "short");
    await expect(call("submit_reading", { file: file("good"), ...NOVEMBER })).rejects.toThrow("ACCOUNT_NUMBER_KEY");
    await local.db.delete(users);
    await expect(call("check_inbox", { files: [file("good")] })).rejects.toThrow("Nobody has set up Pica yet");
  });
});
