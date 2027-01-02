/** Rents, costs and mortgage interest between the owners in the family. Worked out on every visit, like transfers. */
import "server-only";
import { and, asc, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import { isLoan } from "@/lib/accounts";
import { forOthers } from "@/lib/family-balances";
import { paidNotices } from "@/lib/loan-payments";
import { dividedByValue, latestUpTo, sharesOfDebt, type OwnedShare } from "@/lib/properties";
import { rentPartOf } from "@/lib/rent";
import { categoryOfPayment, isPayeeOfPayment } from "@/server/categories";
import { asUser } from "@/server/db/client";
import {
  accounts,
  banks,
  companyExpenses,
  mortgageProperties,
  payeeCategories,
  paymentCategories,
  payments,
  statements,
  terms,
  users,
} from "@/server/db/schema";
import { account } from "@/server/figures";
import { allProperties, borrowersByAccount } from "@/server/properties";
import { isAssigned, isUndecided, partsOfPayments } from "@/server/property-payments";
import { bothSides } from "@/server/transfers";

/** What a payment was for, and what of it belongs to which owners. Without shares, whose it is isn't known. */
interface Shared {
  what: "rent" | "cost" | "interest";
  whole: string;
  parts: { amount: string; shares: OwnedShare[] }[];
  properties: string[];
}

const daysOf = (some: { day: string }[]) => some.map(({ day }) => day);

/**
 * What one person paid for another owner, or received of theirs, and the days of payments that can't be told, as something is
 * unknown. Rents and costs are those assigned to a property, by the shares on their day. Interest is what a mortgage's
 * document asks for, if a payment has its amount, otherwise a payment that is only interest and assigned to a property.
 */
export const paidForOthers = (userId: string) =>
  asUser(userId, async (db) => {
    const properties = await allProperties(db);
    const mortgages = await db.select().from(mortgageProperties);
    const borrowers = await borrowersByAccount(db);
    const notices = await db
      .select({
        accountId: statements.accountId,
        currency: accounts.currency,
        interest: sql<string>`${terms.interest}`,
        amountDue: terms.amountDue,
        dueDay: sql<string>`coalesce(${terms.dueDay}, ${terms.interestTo}, ${statements.lastDay})`,
      })
      .from(terms)
      .innerJoin(statements, eq(statements.id, terms.statementId))
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .where(and(eq(accounts.type, "mortgage"), isNotNull(terms.interest)))
      .orderBy(asc(statements.lastDay), asc(statements.id));
    const due = notices.flatMap(({ interest, amountDue }) => [`-${interest}`, ...(amountDue ? [`-${amountDue}`] : [])]);
    const found = await db
      .select({
        id: payments.id,
        day: payments.day,
        amount: payments.amount,
        text: payments.text,
        category: categoryOfPayment,
        isUndecided: sql<boolean>`${isUndecided(db)}`,
        statementId: payments.statementId,
        account,
        holder: { id: users.id, name: users.name },
      })
      .from(payments)
      .innerJoin(statements, eq(statements.id, payments.statementId))
      .innerJoin(accounts, eq(accounts.id, statements.accountId))
      .innerJoin(banks, eq(banks.id, accounts.bankId))
      .leftJoin(users, eq(users.id, accounts.holderId))
      .leftJoin(payeeCategories, isPayeeOfPayment)
      .leftJoin(paymentCategories, eq(paymentCategories.paymentId, payments.id))
      .leftJoin(companyExpenses, eq(companyExpenses.paymentId, payments.id))
      .where(
        and(
          isNull(companyExpenses.paymentId),
          or(
            isAssigned(db),
            inArray(categoryOfPayment, ["rental_income", "property_upkeep", "loan_interest", "loan_payment"]),
            and(isNull(categoryOfPayment), inArray(payments.amount, due)),
          ),
        ),
      );
    const transfers = await bothSides(db);
    // What a loan's own account lists is paid from another one.
    const paid = found.filter((payment) => !isLoan(payment.account.type) && !transfers.has(payment.id));
    const assigned = await partsOfPayments(db, isAssigned(db));
    const isOfLoan = ({ category }: (typeof paid)[number]) =>
      category === "loan_interest" || category === "loan_payment";
    const paidNotice = paidNotices(
      paid
        .filter((payment) => isOfLoan(payment) || (payment.category === null && !assigned.has(payment.id)))
        .map(({ account: { currency }, ...payment }) => ({ ...payment, currency })),
      notices,
    );

    const ownersOn = (day: string, propertyId: string) =>
      latestUpTo(properties.find(({ id }) => id === propertyId)?.shares ?? [], day, ({ firstDay }) => firstDay)
        ?.shares ?? [];
    const namesOf = (ids: string[]) => properties.filter(({ id }) => ids.includes(id)).map(({ name }) => name);

    /** Divided like the mortgage's debt: as its document says, otherwise by the worth of its properties, and who owns them. */
    const interestOf = (accountId: string, interest: string, day: string): Shared => {
      const ids = mortgages.filter((each) => each.accountId === accountId).map(({ propertyId }) => propertyId);
      const amount = `-${interest}`;
      const printed = sharesOfDebt(borrowers.get(accountId) ?? [], []);
      const worth = properties.flatMap(({ id, values }) => {
        const value = ids.includes(id) ? latestUpTo(values, day, (each) => each.day)?.value : undefined;
        return value ? [{ id, value }] : [];
      });
      const [only] = ids.length === 1 ? ids : [];
      const divided = only ? [{ id: only, amount }] : dividedByValue(amount, worth);
      return {
        what: "interest",
        whole: amount,
        parts:
          printed.length > 0
            ? [{ amount, shares: printed }]
            : divided.map((each) => ({ amount: each.amount, shares: ownersOn(day, each.id) })),
        properties: namesOf(ids),
      };
    };
    /** Null if it is nothing that counts between owners. */
    const sharedOf = ({ id, day, amount, category }: (typeof paid)[number]): Shared | null => {
      const notice = paidNotice.get(id);
      if (notice) {
        return interestOf(notice.accountId, notice.interest, day);
      }
      const parts = assigned.get(id) ?? [];
      const part = category === "loan_interest" ? "interest" : rentPartOf({ amount, category });
      if (parts.length === 0 || part === null || part === "unclear") {
        return null;
      }
      return {
        what: part,
        whole: amount,
        parts: parts.map((each) => {
          const owners = ownersOn(day, each.propertyId);
          // With several mortgages, nobody knows which one it was.
          const [mortgage, ...others] = mortgages.filter(({ propertyId }) => propertyId === each.propertyId);
          const isDebt = part === "interest" && mortgage && others.length === 0;
          return {
            amount: each.amount,
            shares: isDebt ? sharesOfDebt(borrowers.get(mortgage.accountId) ?? [], owners) : owners,
          };
        }),
        properties: namesOf(parts.map(({ propertyId }) => propertyId)),
      };
    };

    const shared = paid.flatMap((payment) => {
      const what = sharedOf(payment);
      return what ? [{ ...payment, ...what }] : [];
    });
    const counted = new Set(shared.map(({ id }) => id));
    // Without a property, there is nobody to share with.
    const open = properties.length > 0 ? paid.filter(({ id }) => !counted.has(id)) : [];
    return {
      flows: shared.flatMap(
        ({ id, day, text, statementId, account: paidFrom, holder, what, whole, parts, properties }) =>
          holder
            ? forOthers(parts, holder).map((flow) => ({
                ...flow,
                id: `${id} ${flow.kind === "paid" ? flow.to.id : flow.from.id}`,
                sender: flow.from.name,
                recipient: flow.to.name,
                paymentId: id,
                ...{ day, currency: paidFrom.currency, text, statementId, account: paidFrom, what, whole, properties },
              }))
            : [],
      ),
      /** For a property, but from or to an account whose holder is open. */
      withoutPayer: daysOf(
        shared.filter(
          ({ holder, parts }) => !holder && parts.some(({ shares }) => shares.some(({ owner }) => owner.isFamily)),
        ),
      ),
      /** For a property or mortgage of which Pica doesn't know whose it was that day. */
      withoutOwner: daysOf(
        shared.filter(
          ({ parts }) =>
            parts.length === 0 ||
            parts.some(({ shares }) => shares.length === 0 || shares.some(({ owner }) => owner.id === null)),
        ),
      ),
      /** Rent and upkeep that nobody has assigned to a property, or to none. */
      withoutProperty: daysOf(
        open.filter(
          (each) => each.isUndecided && (each.category === "rental_income" || each.category === "property_upkeep"),
        ),
      ),
      /** Paid for a loan, without a document that says how much is interest. */
      withoutNotice: daysOf(open.filter((each) => isOfLoan(each) && (each.isUndecided || assigned.has(each.id)))),
    };
  });
