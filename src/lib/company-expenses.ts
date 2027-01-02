/** Work expenses: what somebody paid for their employer, per month, and whether it was paid back. */
import type { Category } from "./categories";
import type { Sum } from "./currency";
import { totals } from "./family";
import { toCents } from "./import/amounts";

/** Never paid for an employer, or by one. */
const NEVER_WORK: readonly (Category | null)[] = [
  "pension_income",
  "investment_income",
  "rental_income",
  "taxes",
  "loan_interest",
  "loan_payment",
  "property_purchase",
  "property_upkeep",
  "rent_deposit",
  "investments",
  "pension_saving",
  "card_settlement",
  "own_transfer",
  "family_transfer",
];
export const canBeCompanyExpense = (category: Category | null) => !NEVER_WORK.includes(category);

interface Marked {
  id: string;
  day: string;
  /** Negative for an expense, positive for a repayment by the employer. */
  amount: string;
  currency: string;
  /** Whether somebody said that it was paid back. */
  isRepaid: boolean;
  /** The day of the salary it was paid back with, if it was. */
  salaryDay: string | null;
}

/** A salary that expenses can have been paid back with. */
export interface Salary {
  id: string;
  day: string;
  currency: string;
  /** What of it didn't pay back other expenses. */
  left: string;
}

/** An expense, with the day of the repayment that paid it back, if Pica found one. */
type Expense<Payment> = Payment & { repaidOn: string | null };
/** A repayment, with the month it paid back, such as "2026-11", if Pica found one. */
export type Repayment<Payment> = Payment & { month: string | null };

export interface ExpenseMonth<Payment> {
  month: string;
  /** In order of their days. */
  expenses: Expense<Payment>[];
  /** What of them wasn't paid back yet, as positive sums, one per currency. Empty if all was. */
  open: Sum[];
}

const isExpense = ({ amount }: Marked) => toCents(amount) < BigInt(0);
/** What expenses add up to, as positive sums, one per currency. */
export const costs = (expenses: Pick<Marked, "amount" | "currency">[]): Sum[] =>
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
      const byHand = group.filter(({ salaryDay }) => salaryDay === null);
      return { group, waiting: open.length > 0 ? open : byHand };
    },
  );
  const repaidOn = new Map<string, string>();
  const repayments: Repayment<Payment>[] = inOrder
    .filter((payment) => !isExpense(payment))
    .map((repayment) => {
      const paid = groups.find(
        ({ waiting }) =>
          waiting.length > 0 &&
          waiting.every(
            ({ id, day, currency }) => !repaidOn.has(id) && day <= repayment.day && currency === repayment.currency,
          ) &&
          costs(waiting).every(({ sum }) => toCents(sum) === toCents(repayment.amount)),
      );
      for (const { id } of paid?.waiting ?? []) {
        repaidOn.set(id, repayment.day);
      }
      return { ...repayment, month: paid?.waiting[0]?.day.slice(0, 7) ?? null };
    });
  const months: ExpenseMonth<Payment>[] = [...Map.groupBy(expenses, ({ day }) => day.slice(0, 7))].map(
    ([month, ofMonth]) => ({
      month,
      expenses: ofMonth.map((expense) => ({ ...expense, repaidOn: repaidOn.get(expense.id) ?? expense.salaryDay })),
      open: costs(ofMonth.filter(({ id, isRepaid }) => !isRepaid && !repaidOn.has(id))),
    }),
  );
  return {
    months: months.reverse(),
    repayments: repayments.reverse(),
    open: costs(expenses.filter(({ id, isRepaid }) => !isRepaid && !repaidOn.has(id))),
  };
}

/** The months with only their open expenses, or only those paid back; none without any. */
export const partsOf = <Payment extends Marked>(months: ExpenseMonth<Payment>[], isOpen: boolean) =>
  months
    .map((month) => ({
      ...month,
      expenses: month.expenses.filter(({ isRepaid, repaidOn }) => isOpen === (!isRepaid && repaidOn === null)),
    }))
    .filter(({ expenses }) => expenses.length > 0);

/**
 * The salaries that could have paid back open expenses, the likeliest first: from a later month, as a month is handed in
 * once it is over, and high enough.
 */
export const possibleSalaries = (open: Pick<Marked, "day" | "amount" | "currency">[], salaries: Salary[]): Salary[] =>
  salaries
    .filter((salary) => {
      const own = open.filter(({ currency }) => currency === salary.currency);
      const cost = own.reduce((sum, { amount }) => sum - toCents(amount), BigInt(0));
      return (
        own.length > 0 &&
        own.every(({ day }) => day.slice(0, 7) < salary.day.slice(0, 7)) &&
        cost <= toCents(salary.left)
      );
    })
    .sort((a, b) => a.day.localeCompare(b.day));

/**
 * Rows of cells as text that a spreadsheet takes as a table. The bank's text could hold a tab, or start like a formula,
 * which a spreadsheet would run.
 */
export const asTable = (rows: string[][]) =>
  rows.map((row) => row.map((cell) => cell.replace(/\s+/g, " ").replace(/^[\s=+\-@]+/, "")).join("\t")).join("\n");
