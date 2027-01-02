/** Regular income and fixed costs. Worked out on every visit, so an import, its undoing or a new category counts at once. */
import "server-only";
import { fromCents, toCents } from "@/lib/import/amounts";
import { regularPayments } from "@/lib/regular";
import { partsOfSalaries } from "@/server/company-expenses";
import { asUser } from "@/server/db/client";
import { absences } from "@/server/db/schema";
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
