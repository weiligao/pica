import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createLocalDb, emptyTables } from "../../../scripts/local-db";
import { addSampleFamily } from "../../../scripts/sample-family";
import { changeAccount } from "@/server/accounts";
import { asUser, useDatabase, type Db } from "./client";
import {
  absences,
  accountNumbers,
  accounts,
  amortizationPlans,
  balanceAlerts,
  banks,
  borrowerPeople,
  borrowers,
  companyExpenses,
  contacts,
  coOwners,
  deposits,
  documents,
  dryRunFiles,
  dryRuns,
  expectedPensions,
  extraRepayments,
  flags,
  holdingClasses,
  holdings,
  importFolders,
  pdfPasswords,
  importLog,
  instruments,
  mortgageProperties,
  payeeCategories,
  payeeProperties,
  paymentCategories,
  paymentChecks,
  paymentProperties,
  paymentNumbers,
  payments,
  properties,
  propertyDocuments,
  propertyShares,
  propertyValues,
  retirementPlans,
  forecastAssumptions,
  propertyYears,
  rents,
  statements,
  suspicionLimits,
  taxResidencies,
  tenancies,
  terms,
  timeDepositTerms,
  trades,
  users,
} from "./schema";

// Postgres's own lock: every query here has no condition at all, as if somebody had forgotten it.

let local: Awaited<ReturnType<typeof createLocalDb>>;
let family: Awaited<ReturnType<typeof addSampleFamily>>;
beforeAll(async () => {
  local = await createLocalDb();
  useDatabase(local.db);
}, 60_000);
afterAll(() => local.client.close());

const TRADE = {
  kind: "fee" as const,
  ...{ day: "2026-11-30", name: "x", currency: "CHF", isPriceInPercent: false },
  ...{ amount: "1", amountCurrency: "CHF", fees: "1", swissTax: "0", otherTax: "0" },
};

/** A made-up statement with one of everything that belongs to it. */
async function addStatement(db: Db, accountId: string) {
  const documentId = crypto.randomUUID();
  const statementId = crypto.randomUUID();
  const file = { onedriveId: documentId, name: "a.pdf", folder: "Statements", status: "filed" } as const;
  await db.insert(documents).values({ id: documentId, ...file });
  await db.insert(accountNumbers).values({ fingerprint: documentId, accountId });
  const period = { firstDay: "2026-11-01", lastDay: "2026-11-30", opening: "100.00", closing: "95.50" };
  await db.insert(statements).values({ id: statementId, accountId, documentId, ...period });
  const paymentId = crypto.randomUUID();
  const payment = { id: paymentId, day: "2026-11-02", amount: "-4.50", text: "Kiosk" };
  await db.insert(payments).values({ statementId, position: 0, ...payment });
  await db.insert(paymentNumbers).values({ paymentId, kind: "account", fingerprint: "x" });
  const holding = { name: "Fonds", class: "shares", currency: "CHF", isPriceInPercent: false, value: "1" } as const;
  await db.insert(holdings).values({ statementId, position: 0, ...holding });
  await db.insert(trades).values({ accountId, documentId, position: 0, ...TRADE });
  await db.insert(terms).values({ statementId, paidIn: "1" });
  await db
    .insert(expectedPensions)
    .values({ statementId, ageMonths: 780, isRegularAge: false, scenario: "expected", capital: "1" });
  await db.insert(borrowers).values({ statementId, position: 0, name: "Anna Muster" });
  await db.insert(flags).values({ documentId, kind: "new_account" });
  await db.insert(importLog).values({ documentId, event: "filed" });
  await db.insert(absences).values({ accountId, firstDay: "2026-10-01" });
  return { documentId, statementId, paymentId };
}
let imported: Awaited<ReturnType<typeof addStatement>>;

beforeEach(async () => {
  await emptyTables(local.client);
  family = await addSampleFamily(local.db);
  imported = await addStatement(local.db, family.everyday);
});

/** The Postgres error code a step fails with. */
const codeOf = (userId: string, step: (db: Db) => Promise<unknown>) =>
  asUser(userId, step).then(
    () => "allowed",
    (error: Error) => /\((\w+)\)/.exec(error.message)?.[1],
  );
const REFUSED = "42501";

describe("reading without a condition", () => {
  const countAll = (userId: string) =>
    asUser(userId, async (db) => [
      await db.$count(accounts),
      await db.$count(banks),
      await db.$count(accountNumbers),
      await db.$count(documents),
      await db.$count(statements),
      await db.$count(payments),
      await db.$count(paymentNumbers),
      await db.$count(holdings),
      await db.$count(trades),
      await db.$count(terms),
      await db.$count(expectedPensions),
      await db.$count(borrowers),
      await db.$count(flags),
      await db.$count(importLog),
      await db.$count(absences),
      (await db.select({ name: users.name }).from(users)).length,
    ]);

  it("shows the family everything, and nothing to a user who doesn't exist, or without a user", async () => {
    expect(await countAll("anna")).toEqual([4, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 3]);
    expect(await countAll("beat")).toEqual([4, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 3]);
    expect(await countAll("nobody")).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(await countAll("")).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it("ends with the transaction, also after an error", async () => {
    await asUser("anna", () => Promise.reject(new Error("stopped"))).catch(() => {});
    // The same connection as before.
    const { rows } = await local.client.query<{ locked: boolean; user: string | null }>(
      `SELECT current_user = 'pica_app' AS locked, current_setting('app.user_id', true) AS "user"`,
    );
    expect(rows[0]?.locked).toBe(false);
    expect(rows[0]?.user ?? "").toBe("");
  });
});

describe("changing without a condition", () => {
  it("works for an account's details, for everybody in the family and nobody else", async () => {
    const named = (name: string) => local.db.$count(accounts, eq(accounts.name, name));
    for (const userId of ["nobody", ""]) {
      await asUser(userId, (db) => db.update(accounts).set({ name: "Fremd" }));
    }
    expect(await named("Fremd")).toBe(0);
    for (const userId of ["beat", "anna"]) {
      await asUser(userId, (db) => db.update(accounts).set({ name: userId }));
      expect(await named(userId)).toBe(4);
    }
    expect(await codeOf("beat", (db) => db.update(accounts).set({ lastDigits: "0000" }))).toBe(REFUSED);
  });

  it("refuses to delete an account, or to make somebody the owner", async () => {
    expect(await codeOf("anna", (db) => db.update(users).set({ isOwner: true }))).toBe(REFUSED);
    expect(await codeOf("anna", (db) => db.delete(accounts))).toBe(REFUSED);
  });
});

describe("categories, classes, plans and work expenses", () => {
  const choose = (userId: string, paymentId: string) =>
    codeOf(userId, async (db) => {
      await db.insert(payeeCategories).values({ payee: userId, category: "cash" });
      await db.insert(paymentCategories).values({ paymentId, category: "cash" });
      await db.insert(holdingClasses).values({ isin: userId, class: "cash" });
      await db.insert(companyExpenses).values({ paymentId });
      await db.update(companyExpenses).set({ isRepaid: true });
      await db.insert(paymentChecks).values({ paymentId, kind: "high" });
      await db.insert(suspicionLimits).values({ name: "high_by", value: 1 });
      await db.insert(balanceAlerts).values({ accountId: family.everyday, side: "below", amount: "1" });
      await db.update(balanceAlerts).set({ seenDay: "2026-12-31" });
      await db.update(suspicionLimits).set({ value: 2 });
      await db
        .insert(amortizationPlans)
        .values({ accountId: family.everyday, firstDay: "2026-12-31", every: "year", amount: "1" });
      await db.update(amortizationPlans).set({ amount: "2" });
      await db.insert(extraRepayments).values({ accountId: family.everyday, day: "2026-12-31", amount: "1" });
      await db.update(extraRepayments).set({ amount: "2" });
      await db.insert(timeDepositTerms).values({ accountId: family.everyday, lastDay: "2027-06-30" });
      await db.update(timeDepositTerms).set({ rate: "1" });
      await db.update(holdingClasses).set({ class: "shares" });
      await db.update(payeeCategories).set({ category: "shopping" });
      await db.update(paymentCategories).set({ category: "shopping" });
    });

  it("are chosen and seen by everybody in the family and nobody else", async () => {
    for (const userId of ["nobody", ""]) {
      expect(await choose(userId, imported.paymentId)).toBe(REFUSED);
    }
    expect(await choose("beat", imported.paymentId)).toBe("allowed");
    const seen = (userId: string) =>
      asUser(userId, async (db) => [
        await db.$count(payeeCategories),
        await db.$count(paymentCategories),
        await db.$count(holdingClasses),
        await db.$count(companyExpenses),
        await db.$count(paymentChecks),
        await db.$count(suspicionLimits),
        await db.$count(balanceAlerts),
        await db.$count(amortizationPlans),
        await db.$count(extraRepayments),
        await db.$count(timeDepositTerms),
      ]);
    expect(await seen("anna")).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
    expect(await seen("nobody")).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    await asUser("nobody", (db) => db.delete(paymentCategories));
    await asUser("nobody", (db) => db.delete(companyExpenses));
    await asUser("nobody", (db) => db.delete(amortizationPlans));
    await asUser("nobody", (db) => db.delete(extraRepayments));
    await asUser("nobody", (db) => db.delete(timeDepositTerms));
    await asUser("nobody", (db) => db.delete(suspicionLimits));
    await asUser("nobody", (db) => db.delete(balanceAlerts));
    expect(await local.db.$count(paymentCategories)).toBe(1);
    expect(await local.db.$count(companyExpenses)).toBe(1);
    expect(await local.db.$count(amortizationPlans)).toBe(1);
    expect(await local.db.$count(extraRepayments)).toBe(1);
    expect(await local.db.$count(timeDepositTerms)).toBe(1);
    expect(await local.db.$count(suspicionLimits)).toBe(1);
    expect(await local.db.$count(balanceAlerts)).toBe(1);
    expect(await codeOf("beat", (db) => db.delete(companyExpenses))).toBe("allowed");
  });
});

describe("retirement forecasts", () => {
  const plan = { birthYear: 1985, retirementAge: 65, lastAge: 95, currency: "CHF", spending: "1" } as const;
  const rates = { inflation: "1", cash: "1", bonds: "1", shares: "1", other: "1" };
  it("are typed in, seen and changed by everybody in the family and nobody else", async () => {
    const add = async (db: Db) => {
      await db.insert(retirementPlans).values({ userId: "anna", ...plan, saving: "1", otherIncome: "1" });
      await db.insert(forecastAssumptions).values(rates);
    };
    const countAll = (userId: string) =>
      asUser(userId, async (db) => [await db.$count(retirementPlans), await db.$count(forecastAssumptions)]);
    expect(await codeOf("nobody", add)).toBe(REFUSED);
    expect(await codeOf("beat", add)).toBe("allowed");
    expect(await countAll("anna")).toEqual([1, 1]);
    expect(await countAll("nobody")).toEqual([0, 0]);
    await asUser("nobody", async (db) => {
      await db.update(retirementPlans).set({ spending: "2" });
      await db.update(forecastAssumptions).set({ shares: "2" });
      await db.delete(retirementPlans);
    });
    expect(await local.db.$count(retirementPlans, eq(retirementPlans.spending, "1"))).toBe(1);
    expect(await local.db.$count(forecastAssumptions, eq(forecastAssumptions.shares, "1"))).toBe(1);
    expect(await codeOf("beat", (db) => db.update(retirementPlans).set({ userId: "beat" }))).toBe(REFUSED);
    await asUser("beat", (db) => db.delete(retirementPlans));
    expect(await countAll("anna")).toEqual([0, 1]);
  });
});

describe("tax residencies", () => {
  it("are typed in, seen and changed by everybody in the family and nobody else", async () => {
    const residency = {
      userId: "anna",
      firstDay: "2020-01-01",
      country: "CH",
      canton: "BE",
      hasOtherHome: false,
    } as const;
    const add = (db: Db) => db.insert(taxResidencies).values(residency);
    expect(await codeOf("nobody", add)).toBe(REFUSED);
    expect(await codeOf("beat", add)).toBe("allowed");
    expect(await asUser("anna", (db) => db.$count(taxResidencies))).toBe(1);
    expect(await asUser("nobody", (db) => db.$count(taxResidencies))).toBe(0);
    await asUser("nobody", async (db) => {
      await db.update(taxResidencies).set({ hasOtherHome: true });
      await db.delete(taxResidencies);
    });
    expect(await local.db.$count(taxResidencies, eq(taxResidencies.hasOtherHome, false))).toBe(1);
    expect(await codeOf("beat", (db) => db.update(taxResidencies).set({ userId: "beat" }))).toBe(REFUSED);
    await asUser("beat", (db) => db.delete(taxResidencies));
    expect(await local.db.$count(taxResidencies)).toBe(0);
  });
});

describe("properties", () => {
  const TABLES = [
    ...[properties, coOwners, propertyShares, propertyValues, borrowerPeople, mortgageProperties],
    ...[payeeProperties, paymentProperties, propertyYears, tenancies, rents, deposits],
    ...[contacts, propertyDocuments],
  ];
  const ones = TABLES.map(() => 1);
  const add = async (db: Db, id: string) => {
    await db.insert(properties).values({ id, name: "Wohnung", kind: "flat", country: "CH", currency: "CHF" });
    await db.insert(coOwners).values({ id, name: "Erika", isFamily: false });
    const share = { propertyId: id, firstDay: "2026-01-01", coOwnerId: id, numerator: 1, denominator: 1 };
    await db.insert(propertyShares).values(share);
    await db.insert(propertyValues).values({ propertyId: id, day: "2026-01-01", value: "1", source: "estimate" });
    await db.insert(borrowerPeople).values({ accountId: family.everyday, name: id, coOwnerId: id });
    await db.insert(mortgageProperties).values({ accountId: family.everyday, propertyId: id });
    await db.insert(payeeProperties).values({ payee: id, propertyId: id });
    await db.insert(paymentProperties).values({ paymentId: imported.paymentId, propertyId: id });
    await db.insert(propertyYears).values({ propertyId: id, year: 2025, fundPaid: "1" });
    await db.insert(tenancies).values({ id, name: "Erika", firstDay: "2026-01-01" });
    await db.insert(rents).values({ tenancyId: id, propertyId: id, firstDay: "2026-01-01", net: "1" });
    await db.insert(deposits).values({ tenancyId: id, agreed: "1", isTenants: true });
    await db.insert(contacts).values({ id, propertyId: id, role: "manager", name: "Erika" });
    await db.insert(propertyDocuments).values({ propertyId: id, documentId: imported.documentId });
  };
  const countAll = (userId: string) =>
    asUser(userId, async (db) => {
      const counts = [];
      for (const table of TABLES) {
        counts.push(await db.$count(table));
      }
      return counts;
    });

  it("are added, seen, changed and deleted by everybody in the family and nobody else", async () => {
    const id = crypto.randomUUID();
    expect(await codeOf("beat", (db) => add(db, id))).toBe("allowed");
    expect(await countAll("anna")).toEqual(ones);
    for (const userId of ["nobody", ""]) {
      expect(await countAll(userId)).toEqual(TABLES.map(() => 0));
      await asUser(userId, async (db) => {
        await db.update(properties).set({ name: "Fremd" });
        await db.update(tenancies).set({ name: "Fremd" });
        await db.update(contacts).set({ name: "Fremd" });
        for (const table of TABLES) {
          await db.delete(table);
        }
      });
    }
    const other = crypto.randomUUID();
    const adding: ((db: Db) => Promise<unknown>)[] = [
      (db) => db.insert(properties).values({ name: "x", kind: "flat", country: "CH", currency: "CHF" }),
      (db) => db.insert(coOwners).values({ name: "x", isFamily: true }),
      (db) =>
        db.insert(propertyShares).values({ propertyId: id, firstDay: "2026-02-01", numerator: 1, denominator: 1 }),
      (db) => db.insert(propertyValues).values({ propertyId: id, day: "2026-02-01", value: "1", source: "estimate" }),
      (db) => db.insert(borrowerPeople).values({ accountId: family.everyday, name: other, userId: "anna" }),
      (db) => db.insert(mortgageProperties).values({ accountId: family.open, propertyId: id }),
      (db) => db.insert(payeeProperties).values({ payee: other, propertyId: id }),
      (db) => db.insert(propertyYears).values({ propertyId: id, year: 2024, fundPaid: "1" }),
      (db) => db.insert(tenancies).values({ name: "x", firstDay: "2026-01-01" }),
      (db) => db.insert(rents).values({ tenancyId: id, propertyId: id, firstDay: "2026-02-01", net: "1" }),
      (db) => db.insert(contacts).values({ propertyId: id, role: "manager", name: "x" }),
    ];
    for (const step of adding) {
      expect(await codeOf("nobody", step)).toBe(REFUSED);
    }
    expect(await countAll("anna")).toEqual(ones);
    expect(await local.db.$count(properties, eq(properties.name, "Wohnung"))).toBe(1);
    expect(await local.db.$count(payeeProperties, eq(payeeProperties.propertyId, id))).toBe(1);
    expect(await local.db.$count(tenancies, eq(tenancies.name, "Erika"))).toBe(1);
    expect(await local.db.$count(contacts, eq(contacts.name, "Erika"))).toBe(1);
    expect(await codeOf("beat", (db) => db.update(properties).set({ currency: "EUR" }))).toBe(REFUSED);
    await asUser("beat", (db) => db.delete(properties));
    expect(await countAll("anna")).toEqual([0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0]);
  });
});

describe("what an import adds", () => {
  it("can be added by the owner only", async () => {
    expect(await codeOf("anna", (db) => addStatement(db, family.open))).toBe("allowed");
    const { documentId, statementId } = imported;
    const file = { onedriveId: "x", name: "x.pdf", folder: "x", status: "filed" } as const;
    const period = { firstDay: "2026-12-01", lastDay: "2026-12-31", opening: "0", closing: "0" };
    const [bank] = await local.db.select({ id: banks.id }).from(banks);
    const account = {
      bankId: bank?.id ?? "",
      type: "other",
      lastDigits: "9999",
      currency: "CHF",
      fileLabel: "x",
    } as const;
    expect(await codeOf("anna", (db) => db.insert(accounts).values({ ...account, fileLabel: "y" }))).toBe("allowed");
    const adding: Record<string, (db: Db) => Promise<unknown>> = {
      bank: (db) => db.insert(banks).values({ name: "x" }),
      account: (db) => db.insert(accounts).values(account),
      document: (db) => db.insert(documents).values(file),
      number: (db) => db.insert(accountNumbers).values({ fingerprint: "x", accountId: family.beatPension }),
      statement: (db) => db.insert(statements).values({ accountId: family.beatPension, documentId, ...period }),
      payment: (db) =>
        db.insert(payments).values({ statementId, position: 1, day: "2026-11-03", amount: "1", text: "x" }),
      paymentNumber: (db) =>
        db.insert(paymentNumbers).values({ paymentId: imported.paymentId, kind: "creditor", fingerprint: "x" }),
      holding: (db) =>
        db.insert(holdings).values({
          ...{ statementId, position: 1, name: "x", class: "shares", currency: "CHF" },
          ...{ isPriceInPercent: false, value: "1" },
        }),
      trade: (db) => db.insert(trades).values({ accountId: family.beatPension, documentId, position: 1, ...TRADE }),
      terms: (db) => db.insert(terms).values({ statementId, paidIn: "1" }),
      expectedPension: (db) =>
        db
          .insert(expectedPensions)
          .values({ statementId, ageMonths: 756, isRegularAge: false, scenario: "expected", capital: "1" }),
      borrower: (db) => db.insert(borrowers).values({ statementId, position: 1, name: "x" }),
      flag: (db) => db.insert(flags).values({ documentId, kind: "new_number" }),
      instrument: (db) => db.insert(instruments).values({ isin: "x", lookedUpOn: "2026-11-01" }),
      absence: (db) => db.insert(absences).values({ accountId: family.beatPension, firstDay: "2026-11-01" }),
      log: (db) => db.insert(importLog).values({ documentId, event: "undone" }),
    };
    for (const [what, step] of Object.entries(adding)) {
      expect([what, await codeOf("beat", step)]).toEqual([what, REFUSED]);
      expect([what, await codeOf("nobody", step)]).toEqual([what, REFUSED]);
    }
  });

  it("is only changed or taken back by the owner, and a statement takes its payments along", async () => {
    const changeAll = (userId: string) =>
      asUser(userId, async (db) => {
        await db.update(documents).set({ folder: "Neu" });
        await db.update(flags).set({ answer: "holder_open", answeredAt: new Date() });
        await db.delete(statements);
        await db.delete(trades);
        await db.delete(accountNumbers);
        await db.delete(absences);
      });
    const counts = async () => [
      await local.db.$count(documents, eq(documents.folder, "Neu")),
      await local.db.$count(flags, eq(flags.answer, "holder_open")),
      await local.db.$count(payments),
      await local.db.$count(paymentNumbers),
      await local.db.$count(holdings),
      await local.db.$count(trades),
      await local.db.$count(terms),
      await local.db.$count(expectedPensions),
      await local.db.$count(borrowers),
      await local.db.$count(accountNumbers),
      await local.db.$count(absences),
      await local.db.$count(importLog),
    ];
    await changeAll("beat");
    expect(await counts()).toEqual([0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
    await changeAll("anna");
    expect(await counts()).toEqual([1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
  });

  it("keeps its figures and its log: not even the owner can rewrite them", async () => {
    expect(await codeOf("anna", (db) => db.update(statements).set({ closing: "1000000" }))).toBe(REFUSED);
    expect(await codeOf("anna", (db) => db.update(payments).set({ amount: "1" }))).toBe(REFUSED);
    expect(await codeOf("anna", (db) => db.delete(payments))).toBe(REFUSED);
    expect(await codeOf("anna", (db) => db.delete(paymentNumbers))).toBe(REFUSED);
    expect(await codeOf("anna", (db) => db.update(accountNumbers).set({ accountId: family.beatPension }))).toBe(
      REFUSED,
    );
    expect(await codeOf("anna", (db) => db.update(holdings).set({ value: "1000000" }))).toBe(REFUSED);
    expect(await codeOf("anna", (db) => db.delete(holdings))).toBe(REFUSED);
    expect(await codeOf("anna", (db) => db.update(trades).set({ amount: "1000000" }))).toBe(REFUSED);
    for (const table of [terms, expectedPensions, borrowers]) {
      expect(await codeOf("anna", (db) => db.delete(table))).toBe(REFUSED);
    }
    expect(await codeOf("anna", (db) => db.update(expectedPensions).set({ capital: "2" }))).toBe(REFUSED);
    expect(await codeOf("anna", (db) => db.update(borrowers).set({ name: "x" }))).toBe(REFUSED);
    expect(await codeOf("anna", (db) => db.delete(documents))).toBe(REFUSED);
    expect(await codeOf("anna", (db) => db.update(importLog).set({ event: "undone" }))).toBe(REFUSED);
    expect(await codeOf("anna", (db) => db.delete(importLog))).toBe(REFUSED);
  });
});

it("lets everybody in the family set a bank's website, and nothing else about it", async () => {
  const set = (userId: string, website: string) => codeOf(userId, (db) => db.update(banks).set({ website }));
  expect(await set("nobody", "https://evil.example/")).toBe("allowed");
  expect(await local.db.$count(banks, eq(banks.website, "https://evil.example/"))).toBe(0);
  expect(await set("beat", "https://musterbank.example/")).toBe("allowed");
  expect(await local.db.$count(banks, eq(banks.website, "https://musterbank.example/"))).toBe(2);
  expect(await set("anna", "http://musterbank.example/")).toBe("23514");
  expect(await codeOf("anna", (db) => db.update(banks).set({ name: "x" }))).toBe(REFUSED);
});

it("shows and lets change a dry run only to the owner", async () => {
  const [dryRun] = await asUser("anna", (db) => db.insert(dryRuns).values({}).returning());
  const noted = { dryRunId: dryRun?.id ?? "", onedriveId: "a", name: "a.pdf" };
  await asUser("anna", (db) => db.insert(dryRunFiles).values(noted));
  for (const table of [dryRuns, dryRunFiles]) {
    expect(await asUser("beat", (db) => db.$count(table))).toBe(0);
    await asUser("beat", (db) => db.delete(table));
    expect(await asUser("anna", (db) => db.$count(table))).toBe(1);
  }
  expect(await codeOf("beat", (db) => db.insert(dryRuns).values({}))).toBe(REFUSED);
  await asUser("anna", (db) => db.delete(dryRuns));
  expect(await local.db.$count(dryRunFiles)).toBe(0);
});

it("shows and lets change the import's folders only to the owner", async () => {
  await asUser("anna", (db) => db.insert(importFolders).values({ folder: "a" }));
  await asUser("beat", (db) => db.update(importFolders).set({ folder: "b" }));
  expect(await asUser("beat", (db) => db.$count(importFolders))).toBe(0);
  expect(await codeOf("beat", (db) => db.insert(importFolders).values({ folder: "b" }))).toBe(REFUSED);
  await asUser("anna", (db) => db.update(importFolders).set({ dryRunFolder: "c" }));
  expect(await local.db.select().from(importFolders)).toEqual([{ id: true, folder: "a", dryRunFolder: "c" }]);
});

it("lets everybody in the family save and remove a PDF's password, but nobody change one", async () => {
  await asUser("beat", (db) => db.insert(pdfPasswords).values({ label: "Musterbank", secret: "x" }));
  expect(await asUser("anna", (db) => db.$count(pdfPasswords))).toBe(1);
  expect(await asUser("nobody", (db) => db.$count(pdfPasswords))).toBe(0);
  expect(await codeOf("nobody", (db) => db.insert(pdfPasswords).values({ label: "a", secret: "x" }))).toBe(REFUSED);
  expect(await codeOf("anna", (db) => db.update(pdfPasswords).set({ secret: "y" }))).toBe(REFUSED);
  await asUser("anna", (db) => db.delete(pdfPasswords));
  expect(await local.db.$count(pdfPasswords)).toBe(0);
});

it("gives no access to a table without a policy, or to what signs people in", async () => {
  // A new table fails here if it is opened to pica_app without a policy.
  const { rows } = await local.client.query<{ name: string }>(`
    SELECT relname AS name FROM pg_class
    WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND NOT relrowsecurity
      AND (has_table_privilege('pica_app', oid, 'SELECT, INSERT, UPDATE, DELETE')
        OR has_any_column_privilege('pica_app', oid, 'SELECT, INSERT, UPDATE'))`);
  expect(rows).toEqual([]);
  for (const table of ["passkeys", "sessions", "invitations", "ceremonies", "uploads", "changes", "people"]) {
    expect(await codeOf("anna", (db) => db.execute(sql`SELECT * FROM ${sql.identifier(table)}`))).toBe(REFUSED);
  }
  expect(await codeOf("anna", (db) => db.select({ code: users.recoveryCodeHash }).from(users))).toBe(REFUSED);
});

it("still works for whoever changes an account through Pica", async () => {
  expect(await changeAccount("anna", family.everyday, { name: "Haushalt", holder: "beat" })).toBe("saved");
  const [account] = await local.db
    .select({ name: accounts.name, holderId: accounts.holderId })
    .from(accounts)
    .where(eq(accounts.id, family.everyday));
  expect(account).toEqual({ name: "Haushalt", holderId: "beat" });
});
