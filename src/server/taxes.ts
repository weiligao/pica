/** Figures for tax returns: where people live, as typed in, and what Pica has of a year. Everybody in the family sees and changes it. */
import "server-only";
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, lte, not, sql } from "drizzle-orm";
import { isLoan, type AccountType } from "@/lib/accounts";
import type { Category } from "@/lib/categories";
import { fromCents, toCents } from "@/lib/import/amounts";
import { partsOfLoan, split } from "@/lib/properties";
import { interestIn, type RentLeft } from "@/lib/rent";
import {
  EARNED,
  grossIncome,
  PAID,
  partOfRent,
  partOfTyped,
  residencyIn,
  returnsIn,
  shareIn,
  taxYear,
  treatmentOf,
  type Residency,
  type TaxFigures,
  type TypedFigures,
} from "@/lib/taxes";
import { accountsOn, propertiesFor } from "@/server/accounts";
import { categoryOfPayment, isPayeeOfPayment } from "@/server/categories";
import { asUser, type Db } from "@/server/db/client";
import {
  accounts,
  companyExpenses,
  documents,
  payeeCategories,
  paymentCategories,
  payments,
  propertyYears,
  statements,
  taxResidencies,
  terms,
  users,
} from "@/server/db/schema";
import { borrowersByAccount } from "@/server/properties";
import { isAssigned, rentOf } from "@/server/property-payments";
import { tradesOf } from "@/server/trades";

/** Newest first. */
export const residenciesFor = (userId: string) =>
  asUser(userId, async (db) =>
    Map.groupBy(
      await db.select().from(taxResidencies).orderBy(desc(taxResidencies.firstDay)),
      (residency) => residency.userId,
    ),
  );

/** Returns whether there is such a person. Replaces what was there for the same day. */
export const saveResidency = (userId: string, personId: string, { firstDay, ...rest }: Omit<Residency, "id">) =>
  asUser(userId, async (db) => {
    if (!(await db.$count(users, eq(users.id, personId)))) {
      return false;
    }
    await db
      .insert(taxResidencies)
      .values({ userId: personId, firstDay, ...rest })
      .onConflictDoUpdate({ target: [taxResidencies.userId, taxResidencies.firstDay], set: rest });
    return true;
  });

/** Returns whether there was one. */
export const removeResidency = (userId: string, id: string) =>
  asUser(userId, async (db) => {
    const removed = await db
      .delete(taxResidencies)
      .where(eq(taxResidencies.id, id))
      .returning({ id: taxResidencies.id });
    return removed.length > 0;
  });

/** Retirement money has certificates of its own, and its value says nothing about taxes. */
const RETIREMENT: readonly AccountType[] = ["pension", "pension_fund", "life_insurance"];

/** What each loan's documents ask for as interest, for which days. */
const loanInterest = (db: Db) =>
  db
    .select({
      accountId: statements.accountId,
      firstDay: sql<string>`${terms.interestFrom}`,
      lastDay: sql<string>`${terms.interestTo}`,
      amount: sql<string>`${terms.interest}`,
    })
    .from(terms)
    .innerJoin(statements, eq(statements.id, terms.statementId))
    .where(and(isNotNull(terms.interest), isNotNull(terms.interestFrom), isNotNull(terms.interestTo)))
    // Of two for the same days, the later one counts.
    .orderBy(desc(statements.lastDay));

/** What was typed in for a year, by property. */
const typedFor = async (db: Db, year: number) =>
  new Map(
    (await db.select().from(propertyYears).where(eq(propertyYears.year, year))).map((each) => [each.propertyId, each]),
  );
const NOTHING: TypedFigures = { taxValue: null, rentalValue: null, fundBalance: null };

/** Each category's payments on somebody's accounts. Those of a property are in its figures. */
const totalsOf = <Key extends Category>(
  db: Db,
  categories: readonly Key[],
  { firstDay, lastDay }: { firstDay: string; lastDay: string },
) =>
  db
    .select({
      holderId: accounts.holderId,
      category: sql<Key>`${categoryOfPayment}`,
      currency: accounts.currency,
      sum: sql<string>`sum(${payments.amount})`,
    })
    .from(payments)
    .innerJoin(statements, eq(statements.id, payments.statementId))
    .innerJoin(accounts, eq(accounts.id, statements.accountId))
    .leftJoin(payeeCategories, isPayeeOfPayment)
    .leftJoin(paymentCategories, eq(paymentCategories.paymentId, payments.id))
    .leftJoin(companyExpenses, eq(companyExpenses.paymentId, payments.id))
    .where(
      and(
        inArray(categoryOfPayment, [...categories]),
        gte(payments.day, firstDay),
        lte(payments.day, lastDay),
        isNull(companyExpenses.paymentId),
        not(sql`coalesce(${isAssigned(db)}, false)`),
      ),
    )
    .groupBy(accounts.holderId, categoryOfPayment, accounts.currency)
    .orderBy(asc(categoryOfPayment), asc(accounts.currency));

/** Tax certificates dated from the last day of a year up to the next one's: nothing says more about which year they are for. */
const certificatesOf = (db: Db, year: number) =>
  db
    .select({ id: documents.id, name: documents.name })
    .from(documents)
    .where(
      and(
        eq(documents.kind, "tax_certificate"),
        eq(documents.status, "filed"),
        gte(documents.filedName, `${year}-12-31`),
        lt(documents.filedName, `${year + 1}-12-31`),
      ),
    )
    .orderBy(asc(documents.filedName));

/** What Pica has for each person's tax returns of a year. */
export async function taxFiguresOf(
  userId: string,
  people: { id: string; name: string }[],
  year: number,
): Promise<TaxFigures[]> {
  const days = taxYear(year);
  const day = days.lastDay;
  const residencies = await residenciesFor(userId);
  const properties = await propertiesFor(userId, day);
  const all = (await accountsOn(userId, day)).toSorted((a, b) => a.bank.localeCompare(b.bank, "de"));
  const trades = (
    await tradesOf(
      userId,
      all.map(({ id }) => id),
    )
  ).filter((trade) => trade.day >= days.firstDay && trade.day <= day);
  const { interest, borrowers, earned, paid, typed, certificates } = await asUser(userId, async (db) => ({
    interest: await loanInterest(db),
    borrowers: await borrowersByAccount(db),
    earned: await totalsOf(db, EARNED, days),
    paid: await totalsOf(db, PAID, days),
    typed: await typedFor(db, year),
    certificates: await certificatesOf(db, year),
  }));
  const loans = all
    .filter(({ type }) => isLoan(type))
    .map((loan) => ({
      ...loan,
      its: properties.filter(({ mortgageIds }) => mortgageIds.includes(loan.id)),
      interest: interestIn(
        interest.filter(({ accountId }) => accountId === loan.id),
        days,
      ),
    }));
  /** Null if it isn't theirs. Of a loan for no property, the account's holder owes all, unless its document says more. */
  const partOf = (personId: string, loan: (typeof loans)[number], amount: string, on: string) => {
    const parts = partsOfLoan(amount, on, borrowers.get(loan.id) ?? [], loan.its);
    if (loan.its.length === 0 && parts.length === 0) {
      return loan.holderId === personId ? amount : null;
    }
    const own = parts.flatMap((part) => split(part.amount, part.shares).filter(({ owner }) => owner.id === personId));
    return own.length > 0 ? fromCents(own.reduce((sum, each) => sum + toCents(each.amount), BigInt(0))) : null;
  };

  const figures: { property: (typeof properties)[number]; rent: RentLeft | null }[] = [];
  for (const property of properties) {
    const isOwned = people.some(({ id }) => shareIn(property.shares, id, days));
    figures.push({ property, rent: isOwned ? await rentOf(userId, property, properties, days) : null });
  }

  return people.map(({ id, name }) => {
    const { stays, unknown } = residencyIn(residencies.get(id) ?? [], days);
    const owned = figures.flatMap(({ property, rent }) => {
      const share = shareIn(property.shares, id, days);
      return share && rent ? [{ property, share, rent, figures: partOfRent(rent.entries, id) }] : [];
    });
    const own = all.filter(({ holderId }) => holderId === id);
    const depots = own
      .filter(({ type }) => !RETIREMENT.includes(type))
      .flatMap((account) => {
        const its = trades.filter(({ accountId }) => accountId === account.id);
        return its.length > 0 ? [{ ...account, trades: its, gross: grossIncome(its) }] : [];
      });
    return {
      ...{ id, name, year, stays, unknown, certificates },
      undivided: loans.filter(
        ({ id: loanId, its, balance }) =>
          its.length > 0 &&
          partsOfLoan(balance ?? "0.00", day, borrowers.get(loanId) ?? [], its).every(({ shares }) => !shares.length),
      ),
      /** Whose holder is open, so that they could be missing. */
      hasOpenAccounts:
        all.some(({ holderId, type }) => holderId === null && !isLoan(type)) ||
        loans.some(({ holderId, its }) => holderId === null && its.length === 0),
      returns: returnsIn(
        stays,
        owned.map(({ property }) => property),
      ).map((each) => ({
        ...each,
        /** Without retirement money and loans. Only Switzerland asks for them, as it taxes wealth. */
        accounts: each.country === "CH" ? own.filter(({ type }) => !isLoan(type) && !RETIREMENT.includes(type)) : [],
        loans:
          each.country === "CH"
            ? loans.flatMap((loan) => {
                // Whose it is, also without a statement.
                const debt = partOf(id, loan, loan.balance ?? "0.00", day);
                const { its: _its, interest: ofYear, ...rest } = loan;
                const sum = ofYear.parts.reduce(
                  (cents, { amount, day: on }) => cents + toCents(partOf(id, loan, amount, on) ?? "0.00"),
                  BigInt(0),
                );
                return debt === null
                  ? []
                  : [
                      {
                        ...rest,
                        balance: loan.balance === null ? null : debt,
                        interest: fromCents(sum),
                        without: ofYear.without,
                      },
                    ];
              })
            : [],
        properties: owned
          .filter(({ property }) => each.isWhole || property.country === each.country)
          .map(({ property, ...rest }) => ({
            ...{ id: property.id, name: property.name, country: property.country, currency: property.currency },
            ...{ treatment: treatmentOf(each, property.country), ...rest },
            typed:
              each.country === "CH"
                ? partOfTyped(typed.get(property.id) ?? NOTHING, property.shares, id, days)
                : NOTHING,
            /** Of its mortgages. */
            banks: [...new Set(property.mortgages.map(({ bank }) => bank))],
          })),
        /** Both countries tax dividends and interest, and Germany also what a sale brought. */
        depots: each.isWhole ? depots : [],
        earned: each.isWhole ? earned.filter(({ holderId }) => holderId === id) : [],
        paid: each.isWhole ? paid.filter(({ holderId }) => holderId === id) : [],
        /** Which kinds of certificates there should be. */
        has: {
          banks: [
            ...new Set(own.filter(({ type }) => !isLoan(type) && !RETIREMENT.includes(type)).map(({ bank }) => bank)),
          ],
          retirement: [...new Set(own.filter(({ type }) => RETIREMENT.includes(type)).map(({ bank }) => bank))],
        },
      })),
    };
  });
}
