import { toCents } from "./amounts";
import type { PendingReason, StatementKind } from "./document";

/** One account over some days, from balance to balance. */
export interface Period {
  firstDay: string;
  lastDay: string;
  opening: string;
  closing: string;
}

const DAY_MS = 86_400_000;
export const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / DAY_MS;
export const addDays = (day: string, days: number) =>
  new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);
/** The month a day begins, counted from year 0; null if it isn't the first of one. */
const monthFrom = (day: string) =>
  day.endsWith("-01") ? Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1 : null;

/** Whether a period is one calendar month, quarter or year. Some banks start it on the last day of the one before. */
export function isCalendarPeriod({ firstDay, lastDay }: Pick<Period, "firstDay" | "lastDay">): boolean {
  const start = monthFrom(firstDay) ?? monthFrom(addDays(firstDay, 1));
  const end = monthFrom(addDays(lastDay, 1));
  if (start === null || end === null) {
    return false;
  }
  const months = end - start;
  return [1, 3, 12].includes(months) && start % months === 0;
}
const isSameAmount = (a: string, b: string) => toCents(a) === toCents(b);

/** Whether `next` starts where `before` ends: the same day or the one after, with the same balance. */
export const continues = (before: Pick<Period, "lastDay" | "closing">, next: Pick<Period, "firstDay" | "opening">) =>
  isAdjacent(before, next) && isSameAmount(before.closing, next.opening);

function isAdjacent(before: Pick<Period, "lastDay">, next: Pick<Period, "firstDay">) {
  const days = daysBetween(before.lastDay, next.firstDay);
  return days === 0 || days === 1;
}

/**
 * Whether a statement fits those Pica has of the account. Banks differ in whether a period starts on the day the last
 * one ended, so one shared day is fine. A gap is too: the statement in between may come later.
 */
export function fit(
  statement: Period,
  existing: Period[],
): "fits" | "duplicate" | Extract<PendingReason, "same_period_differs" | "overlaps" | "does_not_continue"> {
  const same = existing.find((e) => e.firstDay === statement.firstDay && e.lastDay === statement.lastDay);
  if (same) {
    const isEqual = isSameAmount(same.opening, statement.opening) && isSameAmount(same.closing, statement.closing);
    return isEqual ? "duplicate" : "same_period_differs";
  }
  if (existing.some((e) => e.firstDay < statement.lastDay && e.lastDay > statement.firstDay)) {
    return "overlaps";
  }
  const breaks = existing.some(
    (e) =>
      (isAdjacent(e, statement) && !continues(e, statement)) || (isAdjacent(statement, e) && !continues(statement, e)),
  );
  return breaks ? "does_not_continue" : "fits";
}

/** A period with the payments in it. */
interface Listed extends Period {
  payments: { day: string; amount: string }[];
}

/**
 * Whether a statement says only what the account had on one day, and `longer` has the same balance then. Banks differ in
 * whether that is before or after the day's payments.
 */
export function isDayWithin(single: Period, longer: Listed): boolean {
  const { lastDay: day, closing } = single;
  const isSingle = single.firstDay === day && isSameAmount(single.opening, closing);
  if (!isSingle || longer.firstDay === longer.lastDay || day < longer.firstDay || day > longer.lastDay) {
    return false;
  }
  const balanceWith = (isCounted: (on: string) => boolean) =>
    longer.payments
      .filter((payment) => isCounted(payment.day))
      .reduce((total, { amount }) => total + toCents(amount), toCents(longer.opening));
  return [balanceWith((on) => on < day), balanceWith((on) => on <= day)].includes(toCents(closing));
}

/**
 * The first day of a statement that prints none: that of the one Pica has with the same last day, or the day after the
 * last one before it. Otherwise the one worked out.
 */
export function startAmong(
  { firstDay, lastDay, payments }: Pick<Listed, "firstDay" | "lastDay" | "payments">,
  existing: Period[],
): string {
  const same = existing.find((other) => other.lastDay === lastDay);
  const before = existing
    .map((other) => other.lastDay)
    .filter((day) => day >= firstDay && day < lastDay)
    .sort()
    .at(-1);
  const start = same ? same.firstDay : before && addDays(before, 1);
  return start && payments.every(({ day }) => day >= start) ? start : firstDay;
}

/** What an account was worth on a day, as a statement of any kind says. */
export interface DayValue {
  kind: StatementKind;
  lastDay: string;
  closing: string;
}

/** Whether what an account held on a day fits what Pica knows about that day, whatever kind of statement said it. */
export function fitDay(
  value: DayValue,
  existing: DayValue[],
): "fits" | "duplicate" | Extract<PendingReason, "same_period_differs"> {
  const sameDay = existing.filter(({ lastDay }) => lastDay === value.lastDay);
  if (!sameDay.every(({ closing }) => isSameAmount(closing, value.closing))) {
    return "same_period_differs";
  }
  return sameDay.some(({ kind }) => kind === value.kind) ? "duplicate" : "fits";
}

/** Whether nothing is left, or the value changed by more than half since the statement before. */
export function isUnusual(value: DayValue, existing: DayValue[]): boolean {
  const [before] = existing
    .filter(({ lastDay }) => lastDay < value.lastDay)
    .sort((a, b) => b.lastDay.localeCompare(a.lastDay));
  const [now, then] = [toCents(value.closing), before && toCents(before.closing)];
  const abs = (cents: bigint) => (cents < BigInt(0) ? -cents : cents);
  return now === BigInt(0) || (then !== undefined && abs(now - then) * BigInt(2) > abs(then));
}
