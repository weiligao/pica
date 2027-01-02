import { eq } from "drizzle-orm";
import type { AccountType } from "@/lib/accounts";
import type { Category } from "@/lib/categories";
import { fromCents, toCents } from "@/lib/import/amounts";
import type { FlagKind, PendingReason } from "@/lib/import/document";
import { fileLabel, otherFiling, PENDING_FOLDER, sharedFiling, statementFiling } from "@/lib/import/filing";
import type { Db } from "@/server/db/client";
import {
  absences,
  accountNumbers,
  accounts,
  amortizationPlans,
  balanceAlerts,
  banks,
  borrowerPeople,
  borrowers,
  changeLog,
  coOwners,
  contacts,
  deposits,
  companyExpenses,
  documents,
  extraRepayments,
  exchangeRates,
  expectedPensions,
  flags,
  holdings,
  instruments,
  importLog,
  mortgageProperties,
  payeeProperties,
  payments,
  properties,
  propertyShares,
  propertyDocuments,
  propertyValues,
  retirementPlans,
  propertyYears,
  priceIndexes,
  rents,
  statements,
  taxResidencies,
  tenancies,
  terms,
  trades,
} from "@/server/db/schema";
import type { addSampleFamily } from "./sample-family";

type Row = [day: string, text: string, amount: string, payee?: string, category?: Category];

/** Made-up statements for the made-up family, with one of everything that can need a look. */
export async function addSampleFigures(db: Db, family: Awaited<ReturnType<typeof addSampleFamily>>) {
  const [bank] = await db.select({ id: banks.id }).from(banks);
  const [card] = await db
    .insert(accounts)
    .values({
      bankId: bank?.id ?? "",
      type: "card",
      lastDigits: "4321",
      currency: "CHF",
      fileLabel: fileLabel("card", "4321", "CHF"),
    })
    .returning({ id: accounts.id });

  const addDocument = async (values: Omit<typeof documents.$inferInsert, "onedriveId">) => {
    const id = crypto.randomUUID();
    await db
      .insert(documents)
      .values({ id, onedriveId: `file:///0123456789abcdef/0123456789ABCDEF!s${id.replaceAll("-", "")}`, ...values });
    await db.insert(importLog).values({ documentId: id, event: values.status, reason: values.reason });
    return id;
  };
  const addStatement = async (
    accountId: string,
    [bankName, label]: [string, string],
    month: string,
    opening: string,
    rows: Row[],
    { printedName = "Anna Muster", flag, number }: { printedName?: string; flag?: FlagKind; number?: string } = {},
  ) => {
    const lastDay = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).toISOString().slice(0, 10);
    const days = { firstDay: `${month}-01`, lastDay };
    const documentId = await addDocument({
      status: "filed",
      ...statementFiling(bankName, label, { kind: "movements", ...days }),
    });
    const closing = fromCents(rows.reduce((sum, [, , amount]) => sum + toCents(amount), toCents(opening)));
    const statementId = crypto.randomUUID();
    const period = { ...days, opening, closing };
    await db
      .insert(statements)
      .values({ id: statementId, accountId, documentId, printedName, numbers: number ? [number] : [], ...period });
    if (rows.length > 0) {
      await db.insert(payments).values(
        rows.map(([day, text, amount, payee, category], position) => ({
          statementId,
          position,
          day,
          text,
          amount,
          payee,
          category,
        })),
      );
    }
    if (flag) {
      await db.insert(flags).values({ documentId, kind: flag });
    }
    if (number) {
      await db.insert(accountNumbers).values({ fingerprint: number, accountId, documentId, lastDigits: "9753" });
      if (flag !== "new_number") {
        // New when it came, and confirmed since.
        const confirmed = { answer: "same_account", answeredAt: new Date() } as const;
        await db.insert(flags).values({ documentId, kind: "new_number", ...confirmed });
      }
    }
  };

  const everyday: [string, string] = ["Musterbank", "Checking account 1234 CHF"];
  // Two from the year before. Somebody said that there are none in between.
  await addStatement(family.everyday, everyday, "2025-11", "1200.00", [
    ["2025-11-25", "Lohn Beispiel AG", "5150.50", "Beispiel", "income"],
  ]);
  await addStatement(family.everyday, everyday, "2025-12", "6350.50", [
    ["2025-12-18", "Bäckerei am Platz", "-12.80"],
    ["2025-12-23", "Lohn Beispiel AG", "5150.50", "Beispiel", "income"],
  ]);
  await db.insert(absences).values({ accountId: family.everyday, firstDay: "2026-01-01", lastDay: "2026-08-31" });
  await addStatement(family.everyday, everyday, "2026-09", "3200.00", [
    ["2026-09-01", "Nebenkosten Musterstrasse", "-1800.00", "Musterstrasse", "utilities"],
    ["2026-09-25", "Lohn Beispiel AG", "5250.50", "Beispiel", "income"],
    ["2026-09-25", "Kartenabrechnung 4321", "-120.00", undefined, "card_settlement"],
  ]);
  // October is missing.
  await addStatement(
    family.everyday,
    everyday,
    "2026-11",
    "5190.15",
    [
      ["2026-11-02", "Nebenkosten Musterstrasse", "-1800.00", "Musterstrasse", "utilities"],
      ["2026-11-10", "Velowerkstatt Muster, Rechnung 17", "-85.00", "Velowerkstatt Muster", "leisure"],
      ["2026-11-12", "Velowerkstatt Muster, Rechnung 17", "-85.00", "Velowerkstatt Muster", "leisure"],
      ["2026-11-14", "Laden an der Ecke", "-45.60", "Laden an der Ecke", "shopping"],
      ["2026-11-25", "Lohn Beispiel AG", "5250.50", "Beispiel", "income"],
    ],
    { flag: "gap_before" },
  );
  const [euro] = await db
    .insert(accounts)
    .values({
      bankId: bank?.id ?? "",
      holderId: "anna",
      type: "savings",
      lastDigits: "8642",
      currency: "EUR",
      fileLabel: fileLabel("savings", "8642", "EUR"),
    })
    .returning({ id: accounts.id });
  await addStatement(euro?.id ?? "", ["Musterbank", "Savings account 8642 EUR"], "2026-11", "2220.00", [
    ["2026-11-10", "Für die Ferien", "-200.00", "Beat Muster", "family_transfer"],
    ["2026-11-12", "Geschenk", "-150.00", "Cora Muster", "family_transfer"],
    ["2026-11-23", "Rest der Ferien", "80.00", "Beat Muster", "family_transfer"],
    ["2026-11-26", "Für das Billett", "50.00", "Cora Muster", "family_transfer"],
  ]);
  // The other sides, on accounts that are at zero after them.
  const [otherBank] = await db.select({ id: banks.id }).from(banks).where(eq(banks.name, "Beispielbank"));
  const addEuroAccount = async (holderId: string, lastDigits: string, opening: string, rows: Row[]) => {
    const label = fileLabel("everyday", lastDigits, "EUR");
    const [added] = await db
      .insert(accounts)
      .values({
        bankId: otherBank?.id ?? "",
        holderId,
        type: "everyday",
        lastDigits,
        currency: "EUR",
        fileLabel: label,
      })
      .returning({ id: accounts.id });
    const printed =
      holderId === "beat"
        ? { printedName: "Beat Muster", flag: "new_account" as const }
        : { printedName: "Cora Muster" };
    await addStatement(added?.id ?? "", ["Beispielbank", label], "2026-11", opening, rows, printed);
  };
  await addEuroAccount("beat", "6420", "90.00", [
    ["2026-11-10", "Hypothek Bergwohnung, Zins", "-90.00", "Bergbank Beispiel", "loan_interest"],
    ["2026-11-11", "Gutschrift Anna Muster", "200.00", "Anna Muster", "family_transfer"],
    ["2026-11-16", "Überweisung Cora Muster", "-120.00", "Cora Muster", "family_transfer"],
    ["2026-11-20", "Überweisung Anna Muster", "-80.00", "Anna Muster", "family_transfer"],
  ]);
  await addEuroAccount("cora", "7310", "-220.00", [
    ["2026-11-13", "Gutschrift Anna Muster", "150.00", "Anna Muster", "family_transfer"],
    ["2026-11-17", "Gutschrift Beat Muster", "120.00", "Beat Muster", "family_transfer"],
    ["2026-11-25", "Überweisung Anna Muster", "-50.00", "Anna Muster", "family_transfer"],
  ]);
  // Made up, like everything here.
  await db.insert(exchangeRates).values([
    { day: "2026-11-09", currency: "CHF", perEuro: "0.94" },
    { day: "2026-11-30", currency: "CHF", perEuro: "0.95" },
    { day: "2026-11-30", currency: "USD", perEuro: "1.25" },
  ]);
  // Work expenses, on an account that is at zero after them. September's were paid back.
  const [forWork] = await db
    .insert(accounts)
    .values({
      ...{ bankId: bank?.id ?? "", holderId: "anna", type: "everyday", lastDigits: "5599", currency: "CHF" },
      fileLabel: fileLabel("everyday", "5599", "CHF"),
    })
    .returning({ id: accounts.id });
  const workAccount: [string, string] = ["Musterbank", "Checking account 5599 CHF"];
  await addStatement(forWork?.id ?? "", workAccount, "2026-09", "320.00", [
    ["2026-09-06", "Kauf 06.09. Hotel Beispiel, Musterstadt", "-180.00", "Hotel Beispiel", "travel"],
    ["2026-09-07", "Kauf 07.09. Gasthof Muster", "-64.00", "Gasthof Muster", "restaurants"],
  ]);
  await addStatement(forWork?.id ?? "", workAccount, "2026-10", "76.00", [
    ["2026-10-12", "Kauf 12.10. Musterflug", "-320.00", "Musterflug", "travel"],
  ]);
  await addStatement(forWork?.id ?? "", workAccount, "2026-11", "-244.00", [
    ["2026-11-20", "Gutschrift Beispiel AG, Spesen", "244.00", "Beispiel AG"],
  ]);
  const ofWork = await db
    .select({ paymentId: payments.id })
    .from(payments)
    .innerJoin(statements, eq(statements.id, payments.statementId))
    .where(eq(statements.accountId, forWork?.id ?? ""));
  await db.insert(companyExpenses).values(ofWork);
  await db.insert(balanceAlerts).values({ accountId: forWork?.id ?? "", side: "below", amount: "500.00" });
  // An empty one that no figure depends on, for a browser test to change.
  const [empty] = await db
    .insert(accounts)
    .values({
      ...{ bankId: bank?.id ?? "", holderId: "anna", type: "savings", lastDigits: "2211", currency: "CHF" },
      fileLabel: fileLabel("savings", "2211", "CHF"),
    })
    .returning({ id: accounts.id });
  await addStatement(empty?.id ?? "", ["Musterbank", "Savings account 2211 CHF"], "2026-11", "0.00", []);
  const savings: [string, string] = ["Beispielbank", "Savings account 2468 CHF"];
  const beat = { printedName: "Beat Muster" };
  // August and September are missing.
  for (const month of ["2026-07", "2026-10"]) {
    await addStatement(family.beatPension, ["Beispielbank", "Pension account 1357 CHF"], month, "30000.00", [], {
      ...beat,
      number: month === "2026-10" ? "sample" : undefined,
      flag: month === "2026-07" ? "new_account" : undefined,
    });
  }
  await addStatement(family.beatSavings, savings, "2026-10", "12000.00", [], beat);
  await addStatement(family.beatSavings, savings, "2026-11", "12000.00", [["2026-11-30", "Zins", "10.25"]], {
    ...beat,
    flag: "new_number",
    number: "another sample",
  });
  // August and October are missing.
  await addStatement(card?.id ?? "", ["Musterbank", "Credit card 4321 CHF"], "2026-07", "-120.00", []);
  // The other side of the transfer from the everyday account.
  await addStatement(card?.id ?? "", ["Musterbank", "Credit card 4321 CHF"], "2026-09", "-120.00", [
    ["2026-09-28", "Zahlung erhalten, danke", "120.00"],
  ]);
  const rows: Row[] = [["2026-11-20", "Bahnbillett", "-64.00", undefined, "transport"]];
  await addStatement(card?.id ?? "", ["Musterbank", "Credit card 4321 CHF"], "2026-11", "-120.00", rows, {
    flag: "new_account",
  });

  /** A new account of somebody, and how to add a statement to it that is for one day. */
  const addDailyAccount = async (
    [bankName, holderId]: [string, string],
    [type, lastDigits]: [AccountType, string],
    kind: "holdings" | "value" | "loan",
  ) => {
    const [itsBank] = await db.select({ id: banks.id }).from(banks).where(eq(banks.name, bankName));
    const label = fileLabel(type, lastDigits, "CHF");
    const [account] = await db
      .insert(accounts)
      .values({ bankId: itsBank?.id ?? "", holderId, type, lastDigits, currency: "CHF", fileLabel: label })
      .returning({ id: accounts.id });
    const addDay = async (lastDay: string, closing: string, flag?: FlagKind, sharedDocument?: string) => {
      const day = { kind, firstDay: lastDay, lastDay };
      const documentId =
        sharedDocument ?? (await addDocument({ status: "filed", ...statementFiling(bankName, label, day) }));
      const id = crypto.randomUUID();
      await db.insert(statements).values({ id, accountId: account?.id ?? "", documentId, closing, ...day });
      if (flag) {
        await db.insert(flags).values({ documentId, accountId: account?.id, kind: flag });
      }
      return id;
    };
    return Object.assign(addDay, { accountId: account?.id ?? "" });
  };
  type Position = Omit<typeof holdings.$inferInsert, "statementId" | "position">;
  const addHoldings = async (
    owner: [string, string],
    account: ["securities" | "pension", string],
    lastDay: string,
    positions: Position[],
    /** Statements from before, each with a single position. */
    earlier: { day: string; position: Position }[] = [],
  ) => {
    const addDay = await addDailyAccount(owner, account, "holdings");
    for (const { day, position } of earlier) {
      const statementId = await addDay(day, position.value);
      await db.insert(holdings).values({ ...position, statementId, position: 0 });
    }
    const closing = fromCents(
      positions.reduce((sum, { value, ownAccount }) => sum + (ownAccount ? BigInt(0) : toCents(value)), BigInt(0)),
    );
    const statementId = await addDay(lastDay, closing);
    await db.insert(holdings).values(positions.map((each, position) => ({ ...each, statementId, position })));
    return addDay.accountId;
  };
  const chf = { currency: "CHF", isPriceInPercent: false };
  const world = { ...chf, name: "Musterfonds Aktien Welt", isin: "CH0000000015", class: "shares" } as const;
  const depotId = await addHoldings(
    ["Musterbank", "anna"],
    ["securities", "9753"],
    "2026-11-30",
    [
      {
        ...world,
        units: "120",
        price: "101.20",
        value: "12144.00",
      },
      {
        ...chf,
        name: "Sample ETF North America",
        isin: "IE00SAMPLE04",
        class: "shares",
        units: "15.5",
        price: "80.00",
        currency: "USD",
        value: "942.40",
      },
      {
        ...chf,
        name: "1.5% Musterstadt 2031",
        isin: "CH0000000023",
        class: "bonds",
        units: "5000",
        price: "98.5",
        isPriceInPercent: true,
        value: "4937.50",
        accruedInterest: "12.50",
      },
      { ...chf, name: "Konto USD", class: "cash", units: "626.45", currency: "USD", value: "476.10" },
      { ...chf, name: "Privatkonto", class: "cash", units: "5020.15", value: "5020.15", ownAccount: "1234" },
    ],
    [
      {
        day: "2024-12-31",
        position: { ...world, units: "150", price: "96.00", value: "14400.00", purchasePrice: "90.00" },
      },
      { day: "2025-12-31", position: { ...world, units: "150", price: "104.00", value: "15600.00" } },
      { day: "2026-05-31", position: { ...world, units: "150", price: "110.00", value: "16500.00" } },
      { day: "2026-08-31", position: { ...world, units: "150", price: "115.00", value: "17250.00" } },
    ],
  );
  // All that happened in the depot between its first statement and the last.
  type Trade = Omit<typeof trades.$inferInsert, "accountId" | "documentId" | "position">;
  const addTrade = async (kind: "trade" | "dividend" | "cost_information", title: string, trade: Trade) => {
    const paper = { kind, title, sender: "Musterbank", isBank: true, day: trade.day };
    const place = otherFiling(
      paper,
      { bank: "Musterbank", fileLabel: fileLabel("securities", "9753", "CHF") },
      "a.pdf",
    );
    const documentId = await addDocument({
      ...{ status: "filed", ...place, kind, filedName: place.name, filedFolder: place.folder },
    });
    await db.insert(trades).values({ ...trade, accountId: depotId, documentId, position: 0 });
    return documentId;
  };
  const paid = { currency: "CHF", isPriceInPercent: false, amountCurrency: "CHF", swissTax: "0.00", otherTax: "0.00" };
  await addTrade("trade", "Purchase", {
    ...{ ...paid, kind: "buy", day: "2026-06-15", name: "1.5% Musterstadt 2031", isin: "CH0000000023" },
    ...{ units: "5000", price: "97.00", isPriceInPercent: true, amount: "4875.25", fees: "25.25" },
  });
  await addTrade("dividend", "Dividend", {
    ...{ ...paid, kind: "income", day: "2026-07-10", name: world.name, isin: world.isin },
    ...{ units: "150", price: "1.60", amount: "156.00", fees: "0.00", swissTax: "84.00" },
  });
  await addTrade("trade", "Sale", {
    ...{ ...paid, kind: "sell", day: "2026-09-21", name: world.name, isin: world.isin },
    ...{ units: "30", price: "116.00", amount: "3450.50", fees: "29.50" },
  });
  await addTrade("trade", "Purchase", {
    ...{ ...paid, kind: "buy", day: "2026-10-05", name: "Sample ETF North America", isin: "IE00SAMPLE04" },
    ...{ units: "15.5", price: "75.00", currency: "USD", amount: "945.50", fees: "20.50" },
  });
  const feeBill = await addTrade("cost_information", "Custody fee", {
    ...{ ...paid, kind: "fee", day: "2026-11-30", name: "Depotgebühr", amount: "36.00", fees: "36.00" },
  });
  await db.insert(flags).values({ documentId: feeBill, accountId: depotId, kind: "unproven" });
  // What the register would say; the made-up ISINs are in none.
  await db.insert(instruments).values([
    { isin: "CH0000000015", cfi: "CIOIES", class: "shares", lookedUpOn: "2026-12-01" },
    { isin: "IE00SAMPLE04", cfi: "CEOGES", class: "shares", lookedUpOn: "2026-12-01" },
  ]);
  // A Säule 3a in funds.
  await addHoldings(["Beispielbank", "beat"], ["pension", "7531"], "2026-11-30", [
    {
      ...chf,
      name: "Beispielfonds Vorsorge Aktien",
      isin: "CH0000000031",
      class: "shares",
      units: "45.123",
      price: "200.50",
      value: "9047.16",
    },
    {
      ...chf,
      name: "Beispielfonds Vorsorge Immobilien",
      isin: "CH0000000049",
      class: "real_estate",
      units: "10.5",
      price: "100.10",
      value: "1051.05",
    },
    { ...chf, name: "Konto", class: "cash", units: "1.79", value: "1.79" },
  ]);

  await db.insert(banks).values([{ name: "Musterkasse" }, { name: "Beispielversicherung" }]);
  const addCertificate = await addDailyAccount(["Musterkasse", "anna"], ["pension_fund", "4711"], "value");
  await addCertificate("2025-11-30", "74350.00");
  const certificate = await addCertificate("2026-11-30", "85000.00", "unproven");
  await db.insert(terms).values({ statementId: certificate, paidIn: "9600.00", interest: "1050.00" });
  await db.insert(expectedPensions).values(
    (
      [
        [60, "19200", "378000"],
        [61, "20400", "395000"],
        [62, "21600", "412000"],
        [63, "22800", "430000"],
        [64, "24000", "447000"],
        [65, "25200", "465000"],
        [66, "26700", "483000"],
        [67, "28200", "501000"],
      ] as const
    ).map(([age, pension, capital]) => ({
      ...{ statementId: certificate, ageMonths: age * 12, isRegularAge: age === 65, scenario: "expected" as const },
      ...{ rate: "1.25", pension, per: "year" as const, capital },
    })),
  );
  const addInsurance = await addDailyAccount(["Beispielversicherung", "beat"], ["life_insurance", "8080"], "value");
  const insurance = await addInsurance("2026-11-30", "12500.00");
  await db.insert(terms).values({ statementId: insurance, paidIn: "1200.00", surplus: "200.00" });
  await db.insert(expectedPensions).values(
    (
      [
        ["guaranteed", "0.5", "38500"],
        ["low", "1", "41000"],
        ["medium", "2", "46500"],
        ["high", "3.5", "56000"],
      ] as const
    ).map(([scenario, rate, capital]) => ({
      statementId: insurance,
      ageMonths: 65 * 12,
      isRegularAge: false,
      scenario,
      rate,
      capital,
    })),
  );

  const addNotice = await addDailyAccount(["Musterbank", "anna"], ["mortgage", "8888"], "loan");
  await addNotice("2026-08-31", "-502500.00");
  // One document with both mortgages.
  const labels = ["Mortgage 8888 CHF", "Mortgage 8899 CHF"];
  const both = await addDocument({
    status: "filed",
    ...sharedFiling("Musterbank", labels, { kind: "loan", firstDay: "2026-11-30", lastDay: "2026-11-30" }),
  });
  const notice = await addNotice("2026-11-30", "-500000.00", "unproven", both);
  await db.insert(terms).values({
    ...{ statementId: notice, rate: "1.25", rateKind: "fixed", fixedUntil: "2030-03-31" },
    ...{ interest: "1562.50", interestFrom: "2026-10-01", interestTo: "2026-12-31" },
    ...{ repayment: "2500.00", amountDue: "4062.50", dueDay: "2026-12-31" },
  });
  await db.insert(borrowers).values(
    ["Anna Muster", "Beat Muster"].map((name, position) => ({
      ...{ statementId: notice, position, name },
      ...{ numerator: 1, denominator: 2 },
    })),
  );

  const [mortgage] = await db.select({ id: statements.accountId }).from(statements).where(eq(statements.id, notice));
  const mortgageId = mortgage?.id ?? "";
  await db.insert(amortizationPlans).values({
    ...{ accountId: mortgageId, firstDay: "2025-09-30", lastDay: "2037-12-31" },
    ...{ every: "quarter", amount: "2500.00" },
  });

  // Of no property yet.
  const addSaron = await addDailyAccount(["Musterbank", "anna"], ["mortgage", "8899"], "loan");
  const saron = await addSaron("2026-11-30", "-300000.00", "unproven", both);
  await db.insert(terms).values({
    ...{ statementId: saron, rate: "0.95", rateKind: "saron", margin: "0.85" },
    ...{ interest: "728.35", interestFrom: "2026-10-01", interestTo: "2026-12-31" },
    ...{ amountDue: "728.35", dueDay: "2026-12-31" },
  });
  const [saronAccount] = await db.select({ id: statements.accountId }).from(statements).where(eq(statements.id, saron));
  await db.insert(extraRepayments).values({ accountId: saronAccount?.id ?? "", day: "2027-06-30", amount: "20000.00" });

  // A flat of two and its space in the garage, with one mortgage for both, and a flat without a value, of which a part isn't the family's.
  const flat = crypto.randomUUID();
  const other = crypto.randomUUID();
  const garage = crypto.randomUUID();
  const erika = crypto.randomUUID();
  // One after the other, as their order decides which gets a cent left over.
  const addedAt = (second: number) => new Date(Date.UTC(2026, 0, 1, 0, 0, second));
  await db.insert(properties).values([
    {
      id: flat,
      name: "Wohnung am See",
      kind: "flat",
      country: "CH",
      currency: "CHF",
      createdAt: addedAt(1),
      address: "Musterweg 1, 8000 Musterstadt",
    },
    { id: other, name: "Wohnung in den Bergen", kind: "flat", country: "DE", currency: "EUR", createdAt: addedAt(2) },
    { id: garage, name: "Parkplatz am See", kind: "garage", country: "CH", currency: "CHF", createdAt: addedAt(3) },
  ]);
  await db.insert(coOwners).values({ id: erika, name: "Erika", isFamily: false });
  const third = { propertyId: other, firstDay: "2012-05-01", numerator: 1, denominator: 3 };
  const half = { propertyId: flat, firstDay: "2018-04-01", numerator: 1, denominator: 2 };
  await db.insert(propertyShares).values([
    { ...half, userId: "anna" },
    { ...half, userId: "beat" },
    { ...half, propertyId: garage, userId: "anna" },
    { ...half, propertyId: garage, userId: "beat" },
    { ...third, userId: "beat" },
    { ...third, userId: "cora" },
    { ...third, coOwnerId: erika },
  ]);
  await db.insert(propertyValues).values([
    { propertyId: flat, day: "2018-04-01", value: "780000.00", source: "purchase" },
    { propertyId: flat, day: "2025-10-15", value: "900000.00", source: "bank" },
    { propertyId: garage, day: "2025-10-15", value: "100000.00", source: "estimate" },
  ]);
  await db
    .insert(mortgageProperties)
    .values([flat, garage].map((propertyId) => ({ accountId: mortgageId, propertyId })));
  // Its rent and costs, on an account that is at zero after them. September has no statement, and two bills are assigned to nothing.
  const [forRent] = await db
    .insert(accounts)
    .values({
      ...{ bankId: bank?.id ?? "", holderId: "anna", type: "everyday", lastDigits: "3311", currency: "CHF" },
      fileLabel: fileLabel("everyday", "3311", "CHF"),
    })
    .returning({ id: accounts.id });
  const rentAccount: [string, string] = ["Musterbank", "Checking account 3311 CHF"];
  await db.insert(absences).values({ accountId: forRent?.id ?? "", firstDay: "2026-01-01", lastDay: "2026-07-31" });
  const inMonth = (month: string): Row => [
    `${month}-01`,
    ...(["Gutschrift Petra Beispiel, Miete", "2400.00", "Petra Beispiel", "rental_income"] as const),
  ];
  await addStatement(forRent?.id ?? "", rentAccount, "2025-11", "-1850.00", [
    ["2025-11-20", "Hausverwaltung Muster, Akonto", "-550.00", "Hausverwaltung Muster", "property_upkeep"],
  ]);
  await addStatement(forRent?.id ?? "", rentAccount, "2025-12", "-2400.00", [inMonth("2025-12")]);
  await addStatement(forRent?.id ?? "", rentAccount, "2026-08", "-1850.00", [
    inMonth("2026-08"),
    ["2026-08-20", "Hausverwaltung Muster, Akonto", "-550.00", "Hausverwaltung Muster", "property_upkeep"],
  ]);
  await addStatement(forRent?.id ?? "", rentAccount, "2026-10", "-3945.00", [
    inMonth("2026-10"),
    ["2026-10-14", "Sanitär Beispiel, Reparatur", "-225.00", "Sanitär Beispiel", "property_upkeep"],
    ["2026-10-19", "Maler Beispiel, Balkon", "-80.00", "Maler Beispiel", "property_upkeep"],
  ]);
  await addStatement(forRent?.id ?? "", rentAccount, "2026-11", "-1850.00", [
    inMonth("2026-11"),
    ["2026-11-20", "Hausverwaltung Muster, Akonto", "-550.00", "Hausverwaltung Muster", "property_upkeep"],
  ]);
  await db.insert(payeeProperties).values([
    { payee: "hausverwaltung muster", propertyId: flat },
    // One rent for both.
    // A third each of Beat, Cora and somebody outside the family.
    { payee: "bergbank beispiel", propertyId: other },
    { payee: "petra beispiel", propertyId: flat, weight: "2250.00" },
    { payee: "petra beispiel", propertyId: garage, weight: "150.00" },
  ]);
  // Who rents both, with a rise and a deposit, and who rented the flat before.
  const petra = crypto.randomUUID();
  const earlier = crypto.randomUUID();
  await db.insert(tenancies).values([
    {
      id: petra,
      name: "Petra Beispiel",
      phone: "+41 00 000 00 00",
      email: "petra@example.com",
      firstDay: "2022-04-01",
    },
    { id: earlier, name: "Fritz Muster", email: "fritz@example.com", firstDay: "2018-06-01", lastDay: "2022-02-28" },
  ]);
  await db.insert(rents).values([
    { tenancyId: petra, propertyId: flat, firstDay: "2022-04-01", net: "1950.00", additionalCosts: "200.00" },
    { tenancyId: petra, propertyId: garage, firstDay: "2022-04-01", net: "150.00" },
    {
      tenancyId: petra,
      propertyId: flat,
      firstDay: "2024-10-01",
      net: "2050.00",
      additionalCosts: "200.00",
      indexMonth: "2024-08",
    },
    { tenancyId: earlier, propertyId: flat, firstDay: "2018-06-01", net: "1800.00", additionalCosts: "180.00" },
  ]);
  await db.insert(priceIndexes).values([
    { country: "CH", base: "2020-12", month: "2024-08", value: "107.0" },
    { country: "CH", base: "2020-12", month: "2026-11", value: "109.5" },
  ]);
  await db.insert(deposits).values({
    ...{ tenancyId: petra, agreed: "6000.00", bank: "Musterbank", isTenants: true, paidOn: "2022-03-20" },
    ...{ balance: "6012.40", balanceDay: "2025-12-31" },
  });
  await db.insert(contacts).values([
    {
      ...{ propertyId: flat, role: "manager", name: "Hausverwaltung Muster" },
      ...{ phone: "+41 00 000 00 01", email: "verwaltung@example.com" },
    },
    { propertyId: flat, role: "tenant_finder", name: "Umzug Beispiel", email: "umzug@example.com" },
  ]);
  await db.insert(propertyYears).values({
    ...{ propertyId: flat, year: 2025, additionalCosts: "4180.50", fundPaid: "900.00", fundBalance: "11250.00" },
    ...{ taxValue: "420000.00", rentalValue: "18600.00" },
  });
  await db.insert(borrowerPeople).values(
    [
      { name: "Anna Muster", userId: "anna" },
      { name: "Beat Muster", userId: "beat" },
    ].map((each) => ({ accountId: mortgageId, ...each })),
  );

  await db.insert(taxResidencies).values([
    { userId: "anna", firstDay: "2015-03-01", country: "CH", canton: "BE", hasOtherHome: false },
    { userId: "beat", firstDay: "2015-03-01", country: "CH", canton: "BE", hasOtherHome: false },
  ]);

  await db.insert(retirementPlans).values({
    ...{ userId: "anna", birthYear: 1985, retirementAge: 65, lastAge: 95, currency: "CHF" },
    ...{
      spending: "5500.00",
      healthPremium: "420.00",
      saving: "800.00",
      otherIncome: "0.00",
      ahv: "2200.00",
      germanPension: "150.00",
    },
  });

  const others = [
    { kind: "terms", title: "AGB", sender: "Musterbank", isBank: true, day: "2026-03-01" },
    { kind: "invoice", title: "Rechnung", sender: "Beispiel AG", isBank: false, day: "2026-10-12" },
    { kind: "rental_contract", title: "Mietvertrag", sender: "Petra Beispiel", isBank: false, day: "2022-03-10" },
    { kind: "property", title: "Abrechnung", sender: "Hausverwaltung Muster", isBank: false, day: "2026-03-31" },
  ] as const;
  for (const other of others) {
    const { name, folder } = otherFiling(other, null, "a.pdf");
    const file = { name, folder, filedName: name, filedFolder: folder };
    const documentId = await addDocument({ ...file, status: "filed", kind: other.kind });
    if (other.kind === "rental_contract") {
      await db.insert(propertyDocuments).values([flat, garage].map((propertyId) => ({ propertyId, documentId })));
    }
  }
  const waiting: [string, PendingReason][] = [
    ["scan0001.pdf", "scan"],
    ["Auszug Dezember.pdf", "locked"],
    ["Foto.jpg", "not_a_pdf"],
    ["Kontoauszug alt.pdf", "unreadable"],
  ];
  for (const [name, reason] of waiting) {
    await addDocument({ name, folder: PENDING_FOLDER, status: "pending", reason });
  }

  // As the triggers would have noted them.
  const note = (
    at: string,
    values: Omit<typeof changeLog.$inferInsert, "createdAt" | "fields">,
    fields: string[] = [],
  ) => db.insert(changeLog).values({ createdAt: new Date(at), fields, ...values });
  await note(
    "2026-12-28T18:05:00Z",
    {
      ...{ userId: "anna", table: "accounts", action: "changed", subject: { id: family.open } },
      ...{ before: { name: null }, after: { name: "Ferien" } },
    },
    ["name"],
  );
  for (const propertyId of [flat, garage]) {
    await note("2026-12-28T18:20:00Z", {
      ...{ userId: "anna", table: "mortgage_properties", action: "added", before: {}, after: {} },
      subject: { account_id: mortgageId, property_id: propertyId },
    });
  }
  await note(
    "2026-12-30T07:42:00Z",
    {
      ...{ userId: "beat", table: "payee_categories", action: "changed", subject: { payee: "hausverwaltung muster" } },
      ...{ before: { category: "insurance" }, after: { category: "property_upkeep" } },
    },
    ["category"],
  );
  await note("2026-12-30T07:45:00Z", {
    ...{ userId: "beat", table: "suspicion_limits", action: "added", subject: { name: "unknown_from" } },
    ...{ before: {}, after: { value: "800" } },
  });
  await note(
    "2026-12-30T08:10:00Z",
    {
      ...{ userId: "beat", table: "retirement_plans", action: "changed", subject: { user_id: "anna" } },
      ...{ before: {}, after: {} },
    },
    ["spending", "saving"],
  );
}
