/**
 * Which statements an account should have but doesn't: those between two it has, and those due since the latest. How
 * often a bank sends one is learned from the ones there are.
 */
import type { StatementKind } from "./document";
import { addDays, type Period } from "./periods";

export type Days = Pick<Period, "firstDay" | "lastDay">;

/** Somebody said that there is no statement for these days; without a last day, that no more will come. */
export interface Absence {
  firstDay: string;
  lastDay: string | null;
}

/** Banks need some days after a period's end to send its statement. */
const DUE_AFTER_DAYS = 20;
const YEAR = 12;

const date = (day: string) => new Date(day);
const monthsOf = (day: string) => date(day).getUTCFullYear() * 12 + date(day).getUTCMonth();
const firstOfMonth = (months: number) =>
  new Date(Date.UTC(Math.floor(months / 12), months % 12)).toISOString().slice(0, 10);

/** Banks close on weekends, and book nothing on December 31. */
export const isWorkingDay = (day: string) => !day.endsWith("-12-31") && ![0, 6].includes(date(day).getUTCDay());

/** The day, or the first of the next month if this one has no working day left: many months end before their last day. */
function settled(day: string): string {
  const next = firstOfMonth(monthsOf(day) + 1);
  for (let left = day; left < next; left = addDays(left, 1)) {
    if (isWorkingDay(left)) {
      return day;
    }
  }
  return next;
}

/** How many months a statement covers, at least one. */
const lengthOf = ({ firstDay, lastDay }: Days) =>
  Math.max(1, monthsOf(settled(addDays(lastDay, 1))) - monthsOf(settled(firstDay)));

/**
 * The length most statements have, in months. Without one, a year: some accounts get a statement only when something
 * happens, often for only some days.
 */
function usualLength(periods: Days[]): number {
  const counts = new Map<number, number>();
  for (const period of periods.filter(({ firstDay, lastDay }) => addDays(firstDay, 6) <= lastDay)) {
    counts.set(lengthOf(period), (counts.get(lengthOf(period)) ?? 0) + 1);
  }
  const [most] = [...counts].sort(([, a], [, b]) => b - a);
  return most && most[1] * 2 >= periods.length ? most[0] : YEAR;
}

/** Whether statements usually end within a month, as card bills do. */
function endsMidMonth(periods: Days[]): boolean {
  const ends = periods.filter(({ lastDay }) => !settled(addDays(lastDay, 1)).endsWith("-01")).length;
  return ends > 1 && ends * 2 > periods.length;
}

/** The last day of a period of so many months: a month's end, or the day before the one it started on. */
function endOf(firstDay: string, months: number, isMidMonth: boolean): string {
  const next = monthsOf(firstDay) + months;
  const monthEnd = addDays(firstOfMonth(isMidMonth ? next + 1 : next), -1);
  const sameDay = monthEnd.slice(0, 8) + firstDay.slice(8);
  return isMidMonth ? addDays(sameDay < monthEnd ? sameDay : monthEnd, -1) : monthEnd;
}

/** The first day of a period of so many months that ends on a day: a month's first day if it ends with one. */
function startOf(lastDay: string, months: number): string {
  const next = settled(addDays(lastDay, 1));
  const first = firstOfMonth(monthsOf(next) - months);
  const monthEnd = addDays(firstOfMonth(monthsOf(first) + 1), -1);
  const sameDay = first.slice(0, 8) + next.slice(8);
  return sameDay < monthEnd ? sameDay : monthEnd;
}

/**
 * The days each statement covers. One that is only for a day covers those since the one before, as far as they usually
 * come: how often that is, is learned from the days between them; once a year without a pattern.
 */
export function coveredDays(statements: (Days & { kind: StatementKind })[]): Days[] {
  const inOrder = [...statements].sort((a, b) => a.lastDay.localeCompare(b.lastDay));
  const periods = inOrder.filter(({ kind }) => kind === "movements");
  const days = inOrder.filter(({ kind }) => kind !== "movements").map(({ lastDay }) => lastDay);
  const months = usualLength(
    days.slice(1).map((lastDay, i) => ({ firstDay: addDays(days[i] ?? lastDay, 1), lastDay })),
  );
  const covered: Days[] = [];
  for (const { kind, firstDay, lastDay } of inOrder) {
    if (kind === "movements") {
      covered.push({ firstDay, lastDay });
    } else if (!periods.some((period) => period.firstDay <= lastDay && lastDay <= period.lastDay)) {
      const start = startOf(lastDay, months);
      const next = addDays(covered.at(-1)?.lastDay ?? "0001-01-01", 1);
      covered.push({ firstDay: start > next ? start : next, lastDay });
    }
  }
  return covered;
}

/** Oldest first. `today` decides what is due. */
export function missingStatements(periods: Days[], absences: Absence[], today: string): Days[] {
  const inOrder = [...periods].sort((a, b) => a.firstDay.localeCompare(b.firstDay));
  const months = usualLength(inOrder);
  const isMidMonth = endsMidMonth(inOrder);
  const due = addDays(today, -DUE_AFTER_DAYS);
  const missing: Days[] = [];
  inOrder.forEach(({ lastDay: before }, i) => {
    const next = inOrder[i + 1];
    const limit = next && addDays(next.firstDay, -1);
    let firstDay = settled(addDays(before, 1));
    while (limit === undefined || firstDay <= limit) {
      const end = endOf(firstDay, months, isMidMonth);
      const lastDay = limit !== undefined && limit < end ? limit : end;
      if (limit === undefined && lastDay > due) {
        break;
      }
      missing.push({ firstDay, lastDay });
      firstDay = addDays(lastDay, 1);
    }
  });
  const isAbsent = (days: Days) =>
    absences.some(({ firstDay, lastDay }) =>
      lastDay === null
        ? // Until a statement comes after all.
          days.firstDay >= firstDay && !periods.some((period) => period.firstDay > firstDay)
        : days.firstDay >= firstDay && days.lastDay <= lastDay,
    );
  return missing.filter((days) => !isAbsent(days));
}

/** Missing statements that follow each other. */
export interface MissingRange extends Days {
  count: number;
  /** Nothing came after them, so the account may be closed. */
  isLast: boolean;
  /** Ended more than a year ago. */
  isOld: boolean;
}

/** The same, with those that follow each other as one. */
export function missingRanges(periods: Days[], absences: Absence[], today: string): MissingRange[] {
  const ranges: (Days & { count: number })[] = [];
  for (const { firstDay, lastDay } of missingStatements(periods, absences, today)) {
    const range = ranges.at(-1);
    if (range && addDays(range.lastDay, 1) === firstDay) {
      range.lastDay = lastDay;
      range.count++;
    } else {
      ranges.push({ firstDay, lastDay, count: 1 });
    }
  }
  return ranges.map((range) => ({
    ...range,
    isLast: periods.every(({ lastDay }) => lastDay < range.firstDay),
    isOld: range.lastDay < addDays(today, -365),
  }));
}
