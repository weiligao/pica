/** The chart of payments: money in above the line and out below it, per month. */
import type { Category } from "./categories";
import { fromCents, toCents, type Cents } from "./import/amounts";
import { isWorkingDay, type Absence, type Days } from "./import/missing";
import { addDays } from "./import/periods";

export interface Month {
  /** Such as "2026-11". */
  month: string;
  /** IDs of the accounts without a statement for some of its days, so that payments may be missing. */
  missing: string[];
  /** IDs of those of which somebody said that there is no statement for some of its days. Nothing is known of them either. */
  noted: string[];
}

interface Paid {
  month: string;
  category: Category | null;
  /** The ID of the account's holder. */
  holder: string;
  accountId: string;
}

/** What a month's payments of one category and account add up to, money in and out apart. */
export interface MonthlySum extends Paid {
  amount: string;
}

const isIn = (day: string, { firstDay, lastDay }: Partial<Absence>) =>
  (!firstDay || day >= firstDay) && (!lastDay || day <= lastDay);

/**
 * All months from the accounts' first statement to the latest, within the days looked at. Only `isMarked`
 * accounts can be missing.
 */
export function monthsOf(
  accounts: { id: string; statements: Days[]; absences: Absence[]; isMarked: boolean }[],
  range: Partial<Days> = {},
): Month[] {
  const all = accounts.flatMap(({ statements }) => statements);
  const first = all.map(({ firstDay }) => firstDay).sort()[0];
  const last = all
    .map(({ lastDay }) => lastDay)
    .sort()
    .at(-1);
  const expected = accounts
    .filter(({ isMarked }) => isMarked)
    .map(({ id, statements, absences }) => ({
      id,
      first: statements.map(({ firstDay }) => firstDay).sort()[0],
      statements,
      // "No more will come" holds until one does.
      absences: absences.filter(
        ({ firstDay, lastDay }) => lastDay !== null || !statements.some((each) => each.firstDay > firstDay),
      ),
    }));
  const months = new Map<string, { missing: Set<string>; noted: Set<string> }>();
  // To the end of the last month, as another account's statement may end earlier in it.
  for (let day = first; day && last && day.slice(0, 7) <= last.slice(0, 7); day = addDays(day, 1)) {
    if (!isIn(day, range)) {
      continue;
    }
    const month = months.get(day.slice(0, 7)) ?? { missing: new Set(), noted: new Set() };
    months.set(day.slice(0, 7), month);
    if (isWorkingDay(day)) {
      for (const account of expected) {
        if (account.first && account.first <= day && !account.statements.some((days) => isIn(day, days))) {
          const absence = account.absences.find((days) => isIn(day, days));
          if (!absence) {
            month.missing.add(account.id);
          } else if (absence.lastDay !== null) {
            month.noted.add(account.id);
          }
        }
      }
    }
  }
  return [...months].map(([month, { missing, noted }]) => ({ month, missing: [...missing], noted: [...noted] }));
}

const sum = (all: Cents[]) => all.reduce((total, each) => total + each, BigInt(0));
const size = (cents: Cents) => (cents < BigInt(0) ? -cents : cents);

/** Null if a payment couldn't be converted, as a chart that leaves something out would be wrong. */
export function monthlySums(payments: (Paid & { cents: Cents | null })[]): MonthlySum[] | null {
  const known = payments.flatMap(({ cents, ...payment }) => (cents === null ? [] : [{ ...payment, cents }]));
  if (known.length < payments.length) {
    return null;
  }
  const groups = Map.groupBy(known, ({ month, category, accountId, cents }) =>
    [month, category, accountId, cents < BigInt(0)].join(),
  );
  return [...groups.values()].flatMap((group) =>
    group.slice(0, 1).map(({ month, category, holder, accountId }) => ({
      month,
      category,
      holder,
      accountId,
      amount: fromCents(sum(group.map(({ cents }) => cents))),
    })),
  );
}

export type Split = "category" | "holder" | "account";
/** For payments without a category. */
const OPEN = "open";
/** The parts that have no color of their own, together. */
export const OTHER_PARTS = "others";
const COLORS = 8;

function partOf({ category, holder, accountId, amount }: MonthlySum, split: Split | null): string {
  switch (split) {
    case "category":
      return category ?? OPEN;
    case "holder":
      return holder;
    case "account":
      return accountId;
    case null:
      return amount.startsWith("-") ? "out" : "in";
  }
}

/** The largest first. */
function partsBySize(sums: MonthlySum[], split: Split | null): string[] {
  const groups = Map.groupBy(sums, (each) => partOf(each, split));
  return [...groups]
    .map(([id, group]) => ({ id, size: sum(group.map(({ amount }) => size(toCents(amount)))) }))
    .sort((a, b) => Number(b.size > a.size) - Number(b.size < a.size) || a.id.localeCompare(b.id))
    .map(({ id }) => id);
}

export interface Part {
  id: string;
  /** Which of the colors, or null for `OTHER_PARTS`. */
  color: number | null;
}

/** The parts to show, in the order of their colors. Those that are large in `all`, without any filter, always keep theirs. */
export function partsOf(sums: MonthlySum[], all: MonthlySum[], split: Split | null): Part[] {
  const found = partsBySize(sums, split);
  const shown = found.length > COLORS ? found.slice(0, COLORS - 1) : found;
  const usual = (split === null ? ["in", "out"] : partsBySize(all, split)).slice(0, COLORS);
  const free = Array.from({ length: COLORS }, (_, color) => color).filter(
    (color) => !shown.includes(usual[color] ?? ""),
  );
  const parts: Part[] = shown
    .map((id) => ({ id, color: usual.includes(id) ? usual.indexOf(id) : (free.shift() ?? null) }))
    .sort((a, b) => (a.color ?? COLORS) - (b.color ?? COLORS));
  return found.length > shown.length ? [...parts, { id: OTHER_PARTS, color: null }] : parts;
}

export interface Column {
  in: Cents;
  out: Cents;
  /** In the order of the parts. */
  parts: { in: Cents; out: Cents }[];
}

/** What one month adds up to, in all and for each part. */
export function columnOf(sums: MonthlySum[], month: string, parts: Part[], split: Split | null): Column {
  const own = new Set(parts.map(({ id }) => id));
  const ofMonth = sums
    .filter((each) => each.month === month)
    .map((each) => ({ part: partOf(each, split), cents: toCents(each.amount) }))
    .map(({ part, cents }) => ({ part: own.has(part) ? part : OTHER_PARTS, cents }));
  const flows = (some: typeof ofMonth) => {
    const all = some.map(({ cents }) => cents);
    return { in: sum(all.filter((each) => each > BigInt(0))), out: sum(all.filter((each) => each < BigInt(0))) };
  };
  return { ...flows(ofMonth), parts: parts.map(({ id }) => flows(ofMonth.filter(({ part }) => part === id))) };
}

/** Round amounts for the lines of the chart, from the top down, about ten at most. Zero is always one of them. */
export function linesOf(columns: Pick<Column, "in" | "out">[]): Cents[] {
  const largest = (all: Cents[]) => all.map(size).reduce((a, b) => (a > b ? a : b), BigInt(0));
  const [top, bottom] = [largest(columns.map((each) => each.in)), largest(columns.map((each) => each.out))];
  let step = BigInt(100);
  for (let i = 0; step * BigInt(8) < top + bottom; i++) {
    // 1, 2, 5, 10, 20, 50 and so on.
    step = i % 3 === 1 ? (step * BigInt(5)) / BigInt(2) : step * BigInt(2);
  }
  const lines = (most: Cents) => Number((most + step - BigInt(1)) / step);
  return Array.from({ length: lines(top) + lines(bottom) + 1 }, (_, i) => BigInt(lines(top) - i) * step);
}

/** In percent, only for drawing. */
export const shareOf = (part: Cents, whole: Cents) =>
  whole === BigInt(0) ? 0 : Number((size(part) * BigInt(10_000)) / size(whole)) / 100;
