/** What each kind of asset earned in a year, measured the same way, so that they compare. */
import type { AccountType } from "./accounts";
import type { Category } from "./categories";
import { fromCents, toCents, type Cents } from "./import/amounts";
import type { Absence, Days } from "./import/missing";
import { addDays, daysBetween } from "./import/periods";
import { latestUpTo } from "./properties";
import { daysWithout } from "./rent";

export type AssetKind = AccountType | "property";

/** What something was worth on two days, and the money that went in, or came out as a negative amount. */
export interface Course extends Days {
  before: Cents;
  after: Cents;
  flows: { day: string; cents: Cents }[];
}

const ZERO = BigInt(0);
const YEAR = 365;
const sum = (amounts: Cents[]) => amounts.reduce((total, amount) => total + amount, ZERO);
const yearOf = (year: string): Days => ({ firstDay: `${year}-01-01`, lastDay: `${year}-12-31` });
const later = (a: string, b: string) => (a > b ? a : b);
const earlier = (a: string, b: string) => (a < b ? a : b);

interface Movements extends Days {
  /** Null for a statement about one day only. */
  opening: string | null;
  closing: string;
  payments: { day: string; amount: string; category: Category | null }[];
}

/**
 * An account with interest over a year. Null if it had no statement in it, "missing" if some are missing: interest is
 * often paid once for the whole year, so a part of the year says nothing. Fees lower what it earned.
 */
export function courseOfSavings(statements: Movements[], absences: Absence[], year: string): Course | "missing" | null {
  const { firstDay, lastDay } = yearOf(year);
  const own = statements
    .filter((each) => each.firstDay <= lastDay && each.lastDay >= firstDay)
    .sort((a, b) => a.firstDay.localeCompare(b.firstDay));
  const [first, last] = [own[0], own.at(-1)];
  if (!first || !last) {
    return null;
  }
  const isNew = first.opening !== null && toCents(first.opening) === ZERO;
  const from = isNew ? later(first.firstDay, firstDay) : firstDay;
  const to = toCents(last.closing) === ZERO ? earlier(last.lastDay, lastDay) : lastDay;
  const payments = own.flatMap((each) => each.payments);
  const inYear = payments.filter(({ day }) => day >= firstDay && day <= lastDay);
  // Income without saying that it is interest: nobody knows which it is.
  if (
    first.opening === null ||
    daysWithout(own, absences, { firstDay: from, lastDay: to }).length > 0 ||
    inYear.some(({ category }) => category === "income")
  ) {
    return "missing";
  }
  const totalOf = (some: typeof payments) => sum(some.map(({ amount }) => toCents(amount)));
  return {
    firstDay: from,
    lastDay: to,
    before: toCents(first.opening) + totalOf(first.payments.filter(({ day }) => day < firstDay)),
    after: toCents(last.closing) - totalOf(last.payments.filter(({ day }) => day > lastDay)),
    flows: inYear
      .filter(({ category }) => category !== "investment_income" && category !== "bank_fees")
      .map(({ day, amount }) => ({ day, cents: toCents(amount) })),
  };
}

/** Of a balance from its day on. Without a rate, what it earned isn't known. */
interface Deposit {
  day: string;
  balance: string;
  /** A year, in percent. */
  rate: string | null;
  /** When it ends. */
  lastDay: string | null;
}

/** A time deposit over a year: its interest for the days it ran, whenever that is paid. The oldest first. */
export function courseOfDeposit(deposits: Deposit[], year: string): Course | "missing" | null {
  const { firstDay, lastDay } = yearOf(year);
  const runs = deposits.flatMap(({ day, balance, rate, lastDay: end }, i) => {
    const next = deposits[i + 1]?.day ?? addDays(lastDay, 1);
    const [from, to] = [later(day, firstDay), earlier(earlier(end ?? next, next), addDays(lastDay, 1))];
    return from < to && toCents(balance) > ZERO ? [{ from, to, cents: toCents(balance), rate }] : [];
  });
  const [first, last] = [runs[0], runs.at(-1)];
  if (!first || !last) {
    return null;
  }
  if (runs.some(({ rate }) => rate === null)) {
    return "missing";
  }
  const interest = sum(
    runs.map(({ from, to, cents, rate }) => {
      const millionths = BigInt(Math.round(Number(rate) * 1_000_000));
      return (cents * millionths * BigInt(daysBetween(from, to))) / BigInt(YEAR * 100 * 1_000_000);
    }),
  );
  return {
    firstDay: first.from,
    lastDay: addDays(last.to, -1),
    before: first.cents,
    after: last.cents + interest,
    flows: runs.slice(1).map(({ from, cents }, i) => ({ day: from, cents: cents - (runs[i]?.cents ?? ZERO) })),
  };
}

/** What a pension fund or an insurance says about the year up to its day. */
interface Certificate {
  day: string;
  closing: string;
  paidIn: string | null;
  allowances: string | null;
  interest: string | null;
}

/** One of January is about the year before. */
const yearOfCertificate = (day: string) => addDays(day, -31).slice(0, 4);

/** Only its interest counts as earned. When money was paid in isn't printed, so it counts from the middle of the year. */
export function courseOfCertificate(certificates: Certificate[], year: string): Course | "missing" | null {
  const latest = latestUpTo(
    certificates.filter(({ day }) => yearOfCertificate(day) === year),
    "9999",
    ({ day }) => day,
  );
  if (!latest) {
    return null;
  }
  const { day, closing, paidIn, allowances, interest } = latest;
  if (paidIn === null || interest === null) {
    return "missing";
  }
  const [firstDay, after] = [addDays(day, 1 - YEAR), toCents(closing)];
  const put = toCents(paidIn) + toCents(allowances ?? "0.00");
  return {
    ...{ firstDay, lastDay: day, before: after - toCents(interest) - put, after },
    flows: [{ day: addDays(firstDay, Math.floor(YEAR / 2)), cents: put }],
  };
}

interface Value {
  day: string;
  value: string;
}

/** Between two known values it changes evenly, after the latest one not at all. Null before the first. */
export function valueOn(values: Value[], day: string): Cents | null {
  const before = latestUpTo(values, day, (each) => each.day);
  if (!before) {
    return null;
  }
  const [next] = values.filter((each) => each.day > day).sort((a, b) => a.day.localeCompare(b.day));
  const known = toCents(before.value);
  return next
    ? known +
        ((toCents(next.value) - known) * BigInt(daysBetween(before.day, day))) /
          BigInt(daysBetween(before.day, next.day))
    : known;
}

/** How a property's value changed, without its rent and costs. Null while it had none. */
export function courseOfProperty(values: Value[], year: string): Course | null {
  const { firstDay, lastDay } = yearOf(year);
  const [first] = values.map(({ day }) => day).sort();
  const from = first === undefined ? firstDay : later(first, firstDay);
  const [before, after] = [valueOn(values, from), valueOn(values, lastDay)];
  return before === null || after === null || from >= lastDay
    ? null
    : { firstDay: from, lastDay, before, after, flows: [] };
}

/** What was earned, and the money invested, each amount times the days it was invested. */
export interface Earned extends Days {
  gain: Cents;
  capitalDays: bigint;
}

export function earnedIn({ firstDay, lastDay, before, after, flows }: Course): Earned {
  const invested = (day: string) => BigInt(Math.max(0, daysBetween(day, lastDay) + 1));
  return {
    ...{ firstDay, lastDay },
    gain: after - before - sum(flows.map(({ cents }) => cents)),
    capitalDays: before * invested(firstDay) + sum(flows.map(({ day, cents }) => cents * invested(day))),
  };
}

/** What a person has of one account or property in a year. Null for `earned` if something is missing. */
export interface AssetInYear {
  kind: AssetKind;
  year: string;
  name: string;
  holderId: string | null;
  earned: Earned | null;
}

export interface KindReturn extends Days {
  kind: AssetKind;
  gain: string;
  /** The money invested on average. */
  invested: string;
  /** In percent of it. */
  percent: string;
}

/** All of a kind together, the highest return first: an account counts for as much as there was on it, and as long. */
export function returnsByKind(assets: AssetInYear[]): KindReturn[] {
  return [...Map.groupBy(assets, ({ kind }) => kind)]
    .flatMap(([kind, ofKind]) => {
      const known = ofKind.flatMap(({ earned }) => earned ?? []);
      const firstDay = known.map((each) => each.firstDay).sort()[0];
      const lastDay = known
        .map((each) => each.lastDay)
        .sort()
        .at(-1);
      const capitalDays = sum(known.map((each) => each.capitalDays));
      if (!firstDay || !lastDay || capitalDays <= ZERO) {
        return [];
      }
      const days = BigInt(daysBetween(firstDay, lastDay) + 1);
      const gain = sum(known.map((each) => each.gain));
      const scaled = gain * days * BigInt(20_000);
      const percent = (scaled + (gain < ZERO ? -capitalDays : capitalDays)) / (capitalDays * BigInt(2));
      return [
        {
          ...{ kind, firstDay, lastDay, gain: fromCents(gain) },
          ...{ invested: fromCents(capitalDays / days), percent: fromCents(percent) },
        },
      ];
    })
    .sort((a, b) => Number(toCents(b.percent) - toCents(a.percent)));
}
