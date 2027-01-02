/** What is paid back of a mortgage or loan by the plan somebody typed in, and what documents show so far. */
import { fromCents, printedCents, toCents, type Cents } from "./import/amounts";
import { addDays } from "./import/periods";

/** How often, with its months. */
const MONTHS = { month: 1, quarter: 3, half_year: 6, year: 12 } as const;
export type Interval = keyof typeof MONTHS;
/** From the most usual for Swiss mortgages on. */
export const INTERVALS = ["quarter", "month", "half_year", "year"] as const satisfies Interval[];

export interface Plan {
  /** The first payment. The plan before ends here. */
  firstDay: string;
  /** Null: until all is paid back, or another plan starts. */
  lastDay: string | null;
  every: Interval;
  amount: string;
  /** Yearly, in percent. Only if the amount includes interest, so that more and more of it pays back the debt. */
  rate: string | null;
}

/** A single repayment somebody plans, next to any plan. */
export interface Extra {
  day: string;
  amount: string;
}

/** A payment by the plan, and what is owed after it. */
export interface Repayment {
  day: string;
  repaid: Cents;
  /** Without a sign. */
  debt: Cents;
}

const ZERO = BigInt(0);
const TWO = BigInt(2);

/** The day some months later. Counted from the last day of a month, it is always the last one. */
export function monthsLater(day: string, months: number): string {
  const [year, month, ofMonth] = [Number(day.slice(0, 4)), Number(day.slice(5, 7)), Number(day.slice(8))];
  const lastOf = (each: number) => new Date(Date.UTC(year, each, 0));
  const end = lastOf(month + months);
  if (ofMonth < lastOf(month).getUTCDate()) {
    end.setUTCDate(Math.min(ofMonth, end.getUTCDate()));
  }
  return end.toISOString().slice(0, 10);
}

interface Due {
  day: string;
  plan: Pick<Plan, "amount" | "rate" | "every">;
}

/** Every payment by the plans from one day to another, both included. */
function paymentsDue(plans: Plan[], from: string, to: string): Due[] {
  const inOrder = [...plans].sort((a, b) => a.firstDay.localeCompare(b.firstDay));
  return inOrder.flatMap((plan, i) => {
    const next = inOrder[i + 1];
    const end = [to, plan.lastDay ?? to, next ? addDays(next.firstDay, -1) : to].sort()[0] ?? to;
    const due: Due[] = [];
    for (let n = 0, day = plan.firstDay; day <= end; n += 1, day = monthsLater(plan.firstDay, n * MONTHS[plan.every])) {
      if (day >= from) {
        due.push({ day, plan });
      }
    }
    return due;
  });
}

/** The payments by the plans and the single ones, in order. */
function allDue(plans: Plan[], extras: Extra[], from: string, to: string): Due[] {
  const single = extras
    .filter(({ day }) => day >= from && day <= to)
    .map(({ day, amount }): Due => ({ day, plan: { amount, rate: null, every: "year" } }));
  return [...paymentsDue(plans, from, to), ...single].sort((a, b) => a.day.localeCompare(b.day));
}

/** What one payment takes off a debt. */
function repaidOf(debt: Cents, { amount, rate, every }: Pick<Plan, "amount" | "rate" | "every">): Cents {
  const paid = printedCents(amount);
  if (rate === null) {
    return paid < debt ? paid : debt;
  }
  const [whole = "", decimals = ""] = rate.split(".");
  const perYear = BigInt(1200) * BigInt(10) ** BigInt(decimals.length);
  const interest = (debt * BigInt(whole + decimals) * BigInt(MONTHS[every]) * TWO + perYear) / (perYear * TWO);
  const repaid = paid - interest;
  if (repaid <= ZERO) {
    return ZERO;
  }
  return repaid < debt ? repaid : debt;
}

function repay(debt: Cents, due: Due[]): Repayment[] {
  let left = debt;
  const all: Repayment[] = [];
  for (const { day, plan } of due) {
    if (left <= ZERO) {
      break;
    }
    const repaid = repaidOf(left, plan);
    left -= repaid;
    all.push({ day, repaid, debt: left });
  }
  return all;
}

/** An earlier statement of a loan, with its debt as a negative balance, and what it asked to pay back. */
export interface Debt {
  lastDay: string;
  closing: string;
  repayment: string | null;
  dueDay: string | null;
}

/** Over a weekend with holidays, a bank books a repayment some days after it was due. */
const BOOKED_WITHIN_DAYS = 7;
/** Banks count days and round differently: that much per payment that includes interest. */
const INTEREST_SLACK = BigInt(5);

/** The earliest day a payment due around another day may not be booked by then. */
const maybeOpenFrom = (day: string) => addDays(day, 1 - BOOKED_WITHIN_DAYS);

/**
 * From when on payments surely aren't in a statement's debt yet. A notice has the debt before the repayment it asks
 * for, whenever that is due.
 */
function surelyOpenFrom({ lastDay, repayment, dueDay }: Omit<Debt, "closing">): string {
  const dayAfter = addDays(lastDay, 1);
  const asked = repayment === null ? dayAfter : maybeOpenFrom(dueDay ?? lastDay);
  return asked < dayAfter ? asked : dayAfter;
}

/** Whether what a statement asks for can include a single repayment planned for around the same day. */
function asksFor({ lastDay, repayment, dueDay }: Debt, { day, amount }: Extra): boolean {
  const due = dueDay ?? lastDay;
  return (
    repayment !== null &&
    day >= maybeOpenFrom(due) &&
    due >= maybeOpenFrom(day) &&
    printedCents(amount) <= printedCents(repayment)
  );
}

/**
 * Whether a debt is what the statement before led to: the same, less the repayment that statement asked for and all
 * that was planned since. Once with the single repayments of the last days booked, and once without. `wasBooked` says
 * the same of the statement before, null if unknown.
 */
function fits(statement: Debt, before: Debt, plans: Plan[], extras: Extra[], wasBooked: boolean | null) {
  const open = surelyOpenFrom(before);
  const maybeOpen = maybeOpenFrom(before.lastDay);
  const from = open < maybeOpen ? open : maybeOpen;
  const isSince = ({ day }: { day: string }) => day < surelyOpenFrom(statement);
  const askedFor = before.dueDay ?? before.lastDay;
  const hasPlan =
    plans.some(
      ({ firstDay, lastDay }) =>
        maybeOpenFrom(firstDay) <= askedFor && (!lastDay || maybeOpenFrom(askedFor) <= lastDay),
    ) && paymentsDue(plans, from, statement.lastDay).some(isSince);
  // None counts twice: with a plan, what the statement asked for is the plan's payment.
  const isAsked = before.repayment !== null && !hasPlan;
  const asked = isAsked ? [{ day: askedFor, amount: before.repayment ?? "0" }] : [];
  const regular = allDue(plans, asked, from, statement.lastDay).filter(isSince);
  const single = allDue(
    [],
    extras.filter((extra) => !(isAsked && asksFor(before, extra))),
    maybeOpen,
    statement.lastDay,
  );

  const then = -toCents(before.closing);
  const now = -toCents(statement.closing);
  const isLeft = (due: Due[]) => {
    const paid = [...due].sort((a, b) => a.day.localeCompare(b.day));
    const left = repay(then, paid).at(-1)?.debt ?? then;
    const slack = INTEREST_SLACK * BigInt(paid.filter(({ plan }) => plan.rate !== null).length);
    return left - now <= slack && now - left <= slack;
  };
  // Those close to either day may be in its debt already, or not yet.
  const isEarlier = ({ day }: Due) => day < maybeOpenFrom(statement.lastDay);
  const regulars = [regular, regular.filter(({ day }) => day >= open)].flatMap((due) => [due, due.filter(isEarlier)]);
  const singles = [
    ...(wasBooked === true ? [] : [single]),
    ...(wasBooked === false ? [] : [single.filter(({ day }) => day > before.lastDay)]),
  ];
  const isOne = (ofSingle: Due[][]) => regulars.some((due) => ofSingle.some((each) => isLeft([...due, ...each])));
  return { booked: isOne(singles), open: isOne(singles.map((due) => due.filter(isEarlier))) };
}

/** Whether a statement's debt has the single repayments of its last days already. Null if nothing shows it. */
function isBooked(statement: Debt, before: Debt | undefined, plans: Plan[], extras: Extra[]): boolean | null {
  const how = before && fits(statement, before, plans, extras, null);
  return !how || how.booked === how.open ? null : how.booked;
}

/** Whether a debt is what the statements before it, the latest first, led to. */
export function leadsTo(statement: Debt, [before, earlier]: Debt[], plans: Plan[], extras: Extra[]): boolean {
  if (!before) {
    return true;
  }
  const { booked, open } = fits(statement, before, plans, extras, isBooked(before, earlier, plans, extras));
  return booked || open;
}

const MAX_YEARS_AHEAD = 30;

/** Every day with a payment still to come, from the debt of the latest statement. `before` are those before it. */
export function expectedRepayments(
  latest: Debt,
  plans: Plan[],
  extras: Extra[] = [],
  [before]: Debt[] = [],
): Repayment[] {
  const { lastDay, closing } = latest;
  const to = `${Number(lastDay.slice(0, 4)) + MAX_YEARS_AHEAD}${lastDay.slice(4)}`;
  const booked = isBooked(latest, before, plans, extras);
  const isOpen = (extra: Extra) =>
    extra.day > lastDay || (extra.day >= maybeOpenFrom(lastDay) && !(booked ?? !asksFor(latest, extra)));
  const due = [...allDue(plans, [], surelyOpenFrom(latest), to), ...allDue([], extras.filter(isOpen), "", to)];
  const all = repay(
    -toCents(closing),
    due.sort((a, b) => a.day.localeCompare(b.day)),
  );
  // Two on a day are one.
  return all.flatMap((each, i) => {
    const before = all[i - 1];
    if (all[i + 1]?.day === each.day) {
      return [];
    }
    return [before?.day === each.day ? { ...each, repaid: before.repaid + each.repaid } : each];
  });
}

/** What was due since the latest statement, which only the next one shows as paid, and the first one from today on. */
export function sinceStatement(expected: Repayment[], today: string) {
  const due = expected.filter(({ day }) => day < today);
  const [first, last] = [due[0], due.at(-1)];
  return {
    due: first &&
      last && {
        repaid: due.reduce((sum, { repaid }) => sum + repaid, ZERO),
        firstDay: first.day,
        lastDay: last.day,
      },
    next: expected[due.length],
  };
}

/** The last one of each year, for the chart. */
export const yearly = (repayments: Repayment[]): Repayment[] =>
  repayments.filter(({ day }, i) => repayments[i + 1]?.day.slice(0, 4) !== day.slice(0, 4));

/** How the debt changed from one statement to the next, as they show it. */
export interface Change {
  from: string;
  to: string;
  /** More than zero if something was paid back. */
  repaid: string;
}

/** Every change, the latest first, and all that was paid back since the first day known. Null without two of them. */
export function repaidSoFar(
  statements: { firstDay: string; lastDay: string; opening: string | null; closing: string }[],
): { since: string; total: string; changes: Change[] } | null {
  const inOrder = [...statements].sort((a, b) => a.lastDay.localeCompare(b.lastDay));
  const [first] = inOrder;
  const days = [
    ...(first && first.opening !== null ? [{ day: first.firstDay, balance: first.opening }] : []),
    ...inOrder.map(({ lastDay, closing }) => ({ day: lastDay, balance: closing })),
  ];
  const [start] = days;
  if (!start || days.length < 2) {
    return null;
  }
  const changes = days.slice(1).flatMap(({ day, balance }, i) => {
    const before = days[i] ?? start;
    const repaid = toCents(balance) - toCents(before.balance);
    return repaid === ZERO ? [] : [{ from: before.day, to: day, repaid }];
  });
  const total = changes.reduce((sum, { repaid }) => (repaid > ZERO ? sum + repaid : sum), ZERO);
  return {
    since: start.day,
    total: fromCents(total),
    changes: changes.map((change) => ({ ...change, repaid: fromCents(change.repaid) })).reverse(),
  };
}

/** An amount or a rate as people type it, such as "2'500.00", "1 250" or "1.234,50". Null if it isn't one. */
export function typedFigure(typed: string, decimals: number): string | null {
  const plain = typed.replace(/['’\s]/g, "");
  const german = /^\d{1,3}(\.\d{3})+,\d+$/.test(plain) ? plain.replaceAll(".", "") : plain;
  const figure = german.replace(",", ".");
  return new RegExp(`^\\d{1,12}(\\.\\d{1,${decimals}})?$`).test(figure) ? figure : null;
}
