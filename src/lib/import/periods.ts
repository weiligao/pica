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
const dayAfter = (day: string, days: number) => new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);
const isSameAmount = (a: string, b: string) => toCents(a) === toCents(b);

/** Whether `next` starts where `before` ends: the same day or the one after, with the same balance. */
export const continues = (before: Period, next: Period) =>
  isAdjacent(before, next) && isSameAmount(before.closing, next.opening);

function isAdjacent(before: Period, next: Period) {
  const days = daysBetween(before.lastDay, next.firstDay);
  return days === 0 || days === 1;
}

/** The days between an account's statements for which Pica has none, oldest first. */
export function gaps(periods: Pick<Period, "firstDay" | "lastDay">[]): Pick<Period, "firstDay" | "lastDay">[] {
  const inOrder = [...periods].sort((a, b) => a.firstDay.localeCompare(b.firstDay));
  return inOrder.flatMap(({ firstDay }, i) => {
    const before = inOrder[i - 1];
    return before && daysBetween(before.lastDay, firstDay) > 1
      ? [{ firstDay: dayAfter(before.lastDay, 1), lastDay: dayAfter(firstDay, -1) }]
      : [];
  });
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
