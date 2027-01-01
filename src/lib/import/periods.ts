import { toCents } from "./amounts";
import type { PendingReason } from "./document";

/** One account over some days, from balance to balance. */
export interface Period {
  firstDay: string;
  lastDay: string;
  opening: string;
  closing: string;
}

const DAY_MS = 86_400_000;
const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / DAY_MS;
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
export const continues = (before: Period, next: Period) =>
  isAdjacent(before, next) && isSameAmount(before.closing, next.opening);

function isAdjacent(before: Period, next: Period) {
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
