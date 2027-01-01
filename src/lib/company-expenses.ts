/** Work expenses: what somebody paid for their employer, per month, and whether it was paid back. */
import type { Sum } from "./currency";
import { totals } from "./family";
import { toCents } from "./import/amounts";

interface Marked {
  id: string;
  day: string;
  /** Negative for an expense, positive for a repayment by the employer. */
  amount: string;
  currency: string;
  /** Whether somebody said that it was paid back. */
  isRepaid: boolean;
}

/** An expense, with the day of the repayment that paid it back, if Pica found one. */
type Expense<Payment> = Payment & { repaidOn: string | null };
/** A repayment, with the month it paid back, such as "2026-11", if Pica found one. */
export type Repayment<Payment> = Payment & { month: string | null };

export interface ExpenseMonth<Payment> {
  month: string;
  /** In order of their days. */
  expenses: Expense<Payment>[];
  /** What they cost, as positive sums, one per currency. */
  sums: Sum[];
  /** What of it wasn't paid back yet. Empty if all was. */
  open: Sum[];
}

const isExpense = ({ amount }: Marked) => toCents(amount) < BigInt(0);
/** As positive sums. */
const costs = (expenses: Marked[]): Sum[] =>
  totals(expenses.map(({ currency, amount }) => ({ currency, balance: amount.replace("-", "") }))).sort((a, b) =>
    a.currency.localeCompare(b.currency),
  );

/**
 * One person's expenses and the repayments, newest first. A repayment belongs to the oldest month whose expenses in its
 * currency, all from before it, add up to exactly its amount. Otherwise Pica doesn't guess: somebody has to say that a
 * month was paid back, as also for what came with the salary.
 */
export function expensesByMonth<Payment extends Marked>(payments: Payment[]) {
  const inOrder = payments.toSorted((a, b) => a.day.localeCompare(b.day) || a.id.localeCompare(b.id));
  const expenses = inOrder.filter(isExpense);
  const groups = [...Map.groupBy(expenses, ({ day, currency }) => `${day.slice(0, 7)} ${currency}`).values()].map(
    (group) => {
      // What somebody already said was paid back is not in the sum, unless it is all there is.
      const open = group.filter(({ isRepaid }) => !isRepaid);
      return { group, waiting: open.length > 0 ? open : group };
    },
  );
  const repaidOn = new Map<string, string>();
  const repayments: Repayment<Payment>[] = inOrder
    .filter((payment) => !isExpense(payment))
    .map((repayment) => {
      const paid = groups.find(
        ({ waiting }) =>
          waiting.every(
            ({ id, day, currency }) => !repaidOn.has(id) && day <= repayment.day && currency === repayment.currency,
          ) && costs(waiting).every(({ sum }) => toCents(sum) === toCents(repayment.amount)),
      );
      for (const { id } of paid?.waiting ?? []) {
        repaidOn.set(id, repayment.day);
      }
      return { ...repayment, month: paid?.waiting[0]?.day.slice(0, 7) ?? null };
    });
  const months: ExpenseMonth<Payment>[] = [...Map.groupBy(expenses, ({ day }) => day.slice(0, 7))].map(
    ([month, ofMonth]) => ({
      month,
      expenses: ofMonth.map((expense) => ({ ...expense, repaidOn: repaidOn.get(expense.id) ?? null })),
      sums: costs(ofMonth),
      open: costs(ofMonth.filter(({ id, isRepaid }) => !isRepaid && !repaidOn.has(id))),
    }),
  );
  return {
    months: months.reverse(),
    repayments: repayments.reverse(),
    open: costs(expenses.filter(({ id, isRepaid }) => !isRepaid && !repaidOn.has(id))),
  };
}

/**
 * Rows of cells as text that a spreadsheet takes as a table. The bank's text could hold a tab, or start like a formula,
 * which a spreadsheet would run.
 */
export const asTable = (rows: string[][]) =>
  rows.map((row) => row.map((cell) => cell.replace(/\s+/g, " ").replace(/^[\s=+\-@]+/, "")).join("\t")).join("\n");
