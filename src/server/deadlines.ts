/** What has to be done by when, and the terms of time deposits. Everybody in the family sees and changes them. */
import "server-only";
import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { isLoan } from "@/lib/accounts";
import { expectedRepayments } from "@/lib/amortization";
import {
  deadlinesFrom,
  fixedRateEnd,
  isZero,
  suggestedEnd,
  termsThatCount,
  type DepositTerms,
  type Known,
} from "@/lib/deadlines";
import { swissToday } from "@/lib/properties";
import { accountsFor } from "@/server/accounts";
import { asUser, type Db } from "@/server/db/client";
import {
  accounts,
  amortizationPlans,
  extraRepayments,
  payments,
  retirementPlans,
  statements,
  terms,
  timeDepositTerms,
} from "@/server/db/schema";

/** What the statements of mortgages, loans and time deposits say, the latest first. */
const printedTerms = (db: Db) =>
  db
    .select({
      statementId: statements.id,
      accountId: statements.accountId,
      lastDay: statements.lastDay,
      closing: statements.closing,
      rate: terms.rate,
      rateKind: terms.rateKind,
      fixedUntil: terms.fixedUntil,
      repayment: terms.repayment,
      dueDay: terms.dueDay,
    })
    .from(statements)
    .innerJoin(accounts, eq(accounts.id, statements.accountId))
    .leftJoin(terms, eq(terms.statementId, statements.id))
    .where(inArray(accounts.type, ["mortgage", "loan", "time_deposit"]))
    .orderBy(desc(statements.lastDay), desc(statements.firstDay));

type Printed = Awaited<ReturnType<typeof printedTerms>>;

const depositOf = (typed: DepositTerms | undefined, printed: Printed, today: string) =>
  termsThatCount(
    typed ?? null,
    printed.flatMap(({ statementId, rate, fixedUntil }) =>
      fixedUntil ? [{ statementId, rate, lastDay: fixedUntil }] : [],
    ),
    today,
  );

/** Every deadline from today on, the soonest first. */
export async function deadlinesFor(userId: string, today = swissToday()) {
  const all = await accountsFor(userId);
  const { known, retired } = await asUser(userId, async (db) => {
    const printed = Map.groupBy(await printedTerms(db), ({ accountId }) => accountId);
    const plans = Map.groupBy(await db.select().from(amortizationPlans), ({ accountId }) => accountId);
    const extras = Map.groupBy(await db.select().from(extraRepayments), ({ accountId }) => accountId);
    const typed = new Map((await db.select().from(timeDepositTerms)).map((each) => [each.accountId, each]));
    const people = await db
      .select({ id: retirementPlans.userId, born: retirementPlans.birthYear, age: retirementPlans.retirementAge })
      .from(retirementPlans);
    const year = Number(today.slice(0, 4));
    return {
      retired: new Set(people.filter(({ born, age }) => born + age < year).map(({ id }) => id)),
      known: new Map(
        all.map(({ id, type }): [string, Known] => {
          const ofAccount = printed.get(id) ?? [];
          const [ownPlans, ownExtras] = isLoan(type) ? [plans.get(id) ?? [], extras.get(id) ?? []] : [[], []];
          const [latest] = isLoan(type) ? ofAccount : [];
          const before = ofAccount.filter(({ lastDay }) => latest && lastDay < latest.lastDay);
          return [
            id,
            {
              deposit: type === "time_deposit" ? depositOf(typed.get(id), ofAccount, today) : null,
              fixedRate: isLoan(type) ? fixedRateEnd(ofAccount, ownPlans) : null,
              repayments: latest ? expectedRepayments(latest, ownPlans, ownExtras, before) : [],
              extras: ownExtras,
            },
          ];
        }),
      ),
    };
  });
  return deadlinesFrom(all, known, today, (personId) => retired.has(personId));
}

/** The terms of a time deposit that count, and whether somebody typed some in. */
export const depositTermsOf = (userId: string, accountId: string, today = swissToday()) =>
  asUser(userId, async (db) => {
    const [typed] = await db.select().from(timeDepositTerms).where(eq(timeDepositTerms.accountId, accountId));
    const printed = (await printedTerms(db)).filter((each) => each.accountId === accountId);
    return { terms: depositOf(typed, printed, today), isTyped: typed !== undefined };
  });

/** Time deposits with money on them whose end nobody knows, and the one that the payment to open them suggests. */
export async function depositEndsToConfirm(userId: string, today = swissToday()) {
  const deposits = (await accountsFor(userId)).filter(
    ({ type, balance }) => type === "time_deposit" && !isZero(balance),
  );
  if (deposits.length === 0) {
    return [];
  }
  return asUser(userId, async (db) => {
    const printed = Map.groupBy(await printedTerms(db), ({ accountId }) => accountId);
    const typed = new Map((await db.select().from(timeDepositTerms)).map((each) => [each.accountId, each]));
    const found = [];
    for (const account of deposits) {
      // Without a number, no payment can name it.
      if (account.lastDigits === "" || depositOf(typed.get(account.id), printed.get(account.id) ?? [], today)) {
        continue;
      }
      const paidOut = await db
        .select({ day: payments.day, text: payments.text })
        .from(payments)
        .innerJoin(statements, eq(statements.id, payments.statementId))
        .innerJoin(accounts, eq(accounts.id, statements.accountId))
        .where(
          and(
            lt(payments.amount, "0"),
            eq(accounts.currency, account.currency),
            sql`strpos(${payments.text}, ${account.lastDigits}) > 0`,
          ),
        );
      const end = suggestedEnd(account.lastDigits, paidOut);
      // One that is over says nothing about the money that is still there.
      if (end && end.lastDay >= today) {
        found.push({ account, ...end });
      }
    }
    return found;
  });
}

/** Instead of what was typed in before. Returns whether there is such a time deposit. */
export const saveDepositTerms = (userId: string, accountId: string, wanted: DepositTerms): Promise<boolean> =>
  asUser(userId, async (db) => {
    const [account] = await db.select({ type: accounts.type }).from(accounts).where(eq(accounts.id, accountId));
    if (account?.type !== "time_deposit") {
      return false;
    }
    await db
      .insert(timeDepositTerms)
      .values({ accountId, ...wanted })
      .onConflictDoUpdate({ target: timeDepositTerms.accountId, set: wanted });
    return true;
  });

/** Returns whether there were some. */
export const removeDepositTerms = (userId: string, accountId: string): Promise<boolean> =>
  asUser(userId, async (db) => {
    const removed = await db
      .delete(timeDepositTerms)
      .where(eq(timeDepositTerms.accountId, accountId))
      .returning({ accountId: timeDepositTerms.accountId });
    return removed.length > 0;
  });
