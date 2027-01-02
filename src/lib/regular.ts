/** Money that comes in and goes out regularly, recognized by the days and amounts of the payments. */
import { CATEGORY_GROUPS, type Category } from "./categories";
import { fromCents, toCents, type Cents } from "./import/amounts";
import { isWorkingDay, type Absence, type Days } from "./import/missing";
import { addDays } from "./import/periods";
import { RHYTHMS, type Rhythm } from "./suspicious";

interface Paid {
  id: string;
  accountId: string;
  /** The ID of the account's holder; null while it is open. */
  holderId: string | null;
  currency: string;
  day: string;
  /** Negative for money that left the account. */
  amount: string;
  payee: string | null;
  category: Category | null;
}

export interface Regular<Payment> {
  /** The latest one. */
  payment: Payment;
  every: Rhythm;
  /** What usually comes or goes each time, and what that is per month. */
  amount: string;
  perMonth: string;
  /** The day of the first one. */
  since: string;
  /** Whether there may have been earlier ones, on days without a statement. */
  isMaybeOlder: boolean;
}

interface Covered {
  statements: (Days & { accountId: string })[];
  absences: (Absence & { accountId: string })[];
}

/** Money that isn't spent, or that people decide on each time. */
const NEVER: Category[] = [
  "cash",
  "groceries",
  "restaurants",
  "investments",
  "pension_saving",
  "property_purchase",
  "rent_deposit",
  "card_settlement",
  "own_transfer",
  "family_transfer",
];
const INCOME: readonly Category[] = CATEGORY_GROUPS.income;
const BILLS: Category[] = [
  "subscriptions",
  "utilities",
  "phone_internet",
  "insurance",
  "taxes",
  "authorities",
  "bank_fees",
  "loan_interest",
  "loan_payment",
];
const MONTHS: Record<Rhythm, number> = { month: 1, quarter: 3, half_year: 6, year: 12 };
const TIMES = 3;
/** With a year between them, a bill's third would take too long to wait for. */
const TIMES_OF_YEARLY_BILLS = 2;
/** In days, for a payment that is late. */
const LATE = 5;
/** In days. An account nobody has brought statements of for so long says nothing about today. */
const OUTDATED = 180;

const isOut = ({ amount }: Paid) => amount.startsWith("-");
const size = ({ amount }: Paid): Cents => toCents(amount.replace("-", ""));
const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;
const isClose = (a: Cents, b: Cents, percent: number) => {
  const [low, high] = a < b ? [a, b] : [b, a];
  return (high - low) * BigInt(100) <= high * BigInt(percent);
};

/** Whether the account's statements show everything that happened on these days. */
function isCovered(accountId: string, firstDay: string, lastDay: string, { statements, absences }: Covered): boolean {
  const own = statements.filter((each) => each.accountId === accountId);
  const isOver = (day: string) =>
    absences.some(
      (each) =>
        each.accountId === accountId &&
        each.lastDay === null &&
        each.firstDay <= day &&
        // "No more will come" holds until one does.
        !own.some((statement) => statement.firstDay > each.firstDay),
    );
  for (let day = firstDay; day <= lastDay; day = addDays(day, 1)) {
    if (isWorkingDay(day) && !own.some((each) => each.firstDay <= day && day <= each.lastDay) && !isOver(day)) {
      return false;
    }
  }
  return true;
}

/** What was paid on one day counts as one payment, such as a rent in two parts or a salary with a bonus. */
const byDay = <Payment extends Paid>(payments: Payment[]): Payment[] =>
  [...Map.groupBy(payments, ({ day }) => day).values()].flatMap((ofDay) =>
    ofDay.slice(-1).map((last) => ({
      ...last,
      amount: fromCents(ofDay.reduce((sum, each) => sum + toCents(each.amount), BigInt(0))),
    })),
  );

/** The payments that came in a rhythm, back from `last`, and whether any two came directly after each other. A payment may be missing only where a statement is. */
function runTo<Payment extends Paid>(
  last: Payment,
  payments: Payment[],
  { min, max }: { min: number; max: number },
  covered: Covered,
): { run: Payment[]; isCertain: boolean } {
  let isCertain = false;
  const [usual, slack] = [(min + max) / 2, (max - min) / 2];
  const run = [last];
  const first = payments[0]?.day ?? last.day;
  for (let times = 1, next = last; ; times++) {
    const due = times * usual;
    const window = {
      firstDay: addDays(next.day, -Math.floor(due + slack)),
      lastDay: addDays(next.day, -Math.ceil(due - slack)),
    };
    if (window.lastDay < first) {
      return { run, isCertain };
    }
    const offBy = ({ day }: Payment) => Math.abs(daysBetween(day, next.day) - due);
    const [found] = payments
      .filter(({ day }) => window.firstDay <= day && day <= window.lastDay)
      .sort((a, b) => offBy(a) - offBy(b));
    if (found) {
      run.unshift(found);
      isCertain ||= times === 1;
      next = found;
      times = 0;
    } else if (isCovered(next.accountId, window.firstDay, window.lastDay, covered)) {
      return { run, isCertain };
    }
  }
}

/** The one in the middle of a monthly payment's last three, so that a bonus doesn't count; otherwise the latest. */
function usualOf(run: Paid[], every: Rhythm): Cents {
  const sizes = run.slice(every === "month" ? -3 : -1).map(size);
  return sizes.sort((a, b) => Number(a > b) - Number(a < b))[Math.floor(sizes.length / 2)] ?? BigInt(0);
}

/** `payments` are between one person and one payee, in one direction and currency, the oldest first. */
function regularOf<Payment extends Paid>(
  payments: Payment[],
  covered: Covered,
  newest: string,
): Regular<Payment> | "ended" | null {
  const days = byDay(payments);
  // The latest may be an extra one.
  for (const last of days.slice(-2).reverse()) {
    for (const { every, min, max } of RHYTHMS) {
      const { run, isCertain } = runTo(last, days, { min, max }, covered);
      const since = run[0]?.day ?? last.day;
      const { category } = last;
      const isBill = category !== null && (isOut(last) ? BILLS : INCOME).includes(category);
      const times = every === "year" && isBill && isOut(last) ? TIMES_OF_YEARLY_BILLS : TIMES;
      const others = days.filter(({ day }) => day >= since).length - run.length;
      const steps = run.slice(1).filter((each, i) => isClose(size(run[i] ?? each), size(each), 25)).length;
      // Without two in a row, a rarer payment looks the same. Somebody paid every week has one in each window, too.
      if (
        !isCertain ||
        run.length < times ||
        others * 3 > run.length ||
        (!isBill && steps * 3 < (run.length - 1) * 2)
      ) {
        continue;
      }
      const due = addDays(last.day, max + LATE);
      if (due < addDays(newest, -OUTDATED) || isCovered(last.accountId, last.day, due, covered)) {
        return "ended";
      }
      const usual = usualOf(run, every);
      const months = BigInt(MONTHS[every]);
      const sign = isOut(last) ? BigInt(-1) : BigInt(1);
      return {
        payment: last,
        every,
        amount: fromCents(sign * usual),
        perMonth: fromCents(sign * ((usual * BigInt(2) + months) / (months * BigInt(2)))),
        since,
        isMaybeOlder: !isCovered(run[0]?.accountId ?? "", addDays(since, -max), addDays(since, -min), covered),
      };
    }
  }
  return null;
}

/** Payments of about the same amount together, such as those for each of two contracts. */
function byAmount<Payment extends Paid>(payments: Payment[]): Payment[][] {
  const groups: Payment[][] = [];
  for (const payment of payments) {
    const group = groups.find((each) => {
      const last = each.at(-1);
      return last && isClose(size(last), size(payment), 10);
    });
    if (group) {
      group.push(payment);
    } else {
      groups.push([payment]);
    }
  }
  return groups;
}

/** What still comes in or goes out regularly. `payments` are without transfers and work expenses. */
export function regularPayments<Payment extends Paid>(payments: Payment[], covered: Covered): Regular<Payment>[] {
  const inOrder = payments.toSorted((a, b) => a.day.localeCompare(b.day) || a.id.localeCompare(b.id));
  // Not today, or nothing would be left when the newest statements are old.
  const newest = inOrder.at(-1)?.day ?? "";
  const possible = inOrder.filter(
    ({ payee, category }) => payee !== null && (category === null || !NEVER.includes(category)),
  );
  // By person, as a payment can move to another account of theirs.
  const groups = Map.groupBy(possible, (payment) =>
    JSON.stringify([
      payment.holderId ?? payment.accountId,
      payment.currency,
      payment.payee?.toLowerCase(),
      isOut(payment),
    ]),
  );
  return [...groups.values()].flatMap((group) => {
    const together = regularOf(group, covered, newest);
    const found = together === null ? byAmount(group).map((some) => regularOf(some, covered, newest)) : [together];
    return found.filter((each) => each !== null && each !== "ended");
  });
}
