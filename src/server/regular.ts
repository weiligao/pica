/** Regular income and fixed costs. Worked out on every visit, so an import, its undoing or a new category counts at once. */
import "server-only";
import { isZero } from "@/lib/deadlines";
import { fromCents, toCents } from "@/lib/import/amounts";
import { notAmongCosts } from "@/lib/loan-payments";
import { regularPayments } from "@/lib/regular";
import { accountsFor } from "@/server/accounts";
import { partsOfSalaries } from "@/server/company-expenses";
import { asUser } from "@/server/db/client";
import { absences } from "@/server/db/schema";
import { interestNotices } from "@/server/figures";
import { borrowersByAccount } from "@/server/properties";
import { paymentsWithoutTransfers } from "@/server/suspicious";

export async function regularFor(userId: string) {
  const { payments, covered } = await paymentsWithoutTransfers(userId);
  const { noted, parts } = await asUser(userId, async (db) => ({
    noted: await db.select().from(absences),
    parts: await partsOfSalaries(db),
  }));
  return regularPayments(
    payments
      .filter(({ isCompanyExpense }) => !isCompanyExpense)
      .map((payment) => ({
        ...payment,
        holderId: payment.holder?.id ?? null,
        // Without what paid expenses back.
        amount: fromCents(toCents(payment.amount) - toCents(parts.get(payment.id) ?? "0.00")),
      })),
    { statements: covered, absences: noted },
  );
}

/**
 * The loans with a known interest that isn't among these regular payments, and the IDs of the people who owe each, or
 * whose account it is while that is open.
 */
export async function loansLeftOut(userId: string, found: Awaited<ReturnType<typeof regularFor>>) {
  const open = (await accountsFor(userId)).filter(({ balance }) => !isZero(balance));
  const { notices, borrowers } = await asUser(userId, async (db) => ({
    notices: await interestNotices(db, ["mortgage", "loan"]),
    borrowers: await borrowersByAccount(db),
  }));
  const costs = found.filter(({ perMonth }) => perMonth.startsWith("-")).map(({ payment }) => payment);
  const leftOut = notAmongCosts(costs, notices);
  return open.flatMap((account) => {
    const notice = leftOut.find(({ accountId }) => accountId === account.id);
    const people = (borrowers.get(account.id) ?? []).flatMap(({ person }) => person?.id ?? []);
    return notice?.firstDay && notice.lastDay
      ? [
          {
            ...{ account, currency: notice.currency, interest: notice.interest },
            ...{ firstDay: notice.firstDay, lastDay: notice.lastDay },
            people: people.length > 0 ? people : [account.holder?.id ?? "open"],
          },
        ]
      : [];
  });
}
