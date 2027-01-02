import type { HoldingClass } from "./holdings";
import { fromCents, toCents, type Cents } from "./import/amounts";
import { daysBetween } from "./import/periods";
import { securityOf, UNITS_SIGN, type TradeKind } from "./trades";

/** What an account held on the day of a statement. */
export interface Snapshot {
  day: string;
  positions: { name: string; isin: string | null; class: HoldingClass; units: string | null; value: string }[];
}

/** A trade with its money in the account's currency. */
export interface ValuedTrade {
  kind: TradeKind;
  day: string;
  name: string;
  isin: string | null;
  units: string | null;
  /** Paid or received in the end. Null for units that came or went without money. */
  amount: Cents | null;
  fees: Cents;
  taxes: Cents;
  /** Whether there is an exchange rate for its day. Without one, its money isn't known. */
  hasRate: boolean;
}

/** Why a span has no return. */
export type Missing =
  /** The units before, with what was bought and sold, aren't the units after. */
  | { kind: "units"; name: string; before: string; after: string; expected: string }
  /** A statement doesn't print how many there are. */
  | { kind: "not_printed"; name: string }
  /** In another currency, without an exchange rate for its day. */
  | { kind: "rate"; name: string; day: string }
  /** Moved from or to another depot, and no document says what it was worth. */
  | { kind: "transfer"; name: string; day: string };

/** All in the account's currency. */
export interface Result {
  before: string;
  after: string;
  /** With fees. */
  bought: string;
  /** What was received, before taxes. */
  sold: string;
  income: string;
  /** Fees for the depot itself. Those of a trade are in what was bought or sold. */
  custody: string;
  /** What was earned, before taxes and after all costs. */
  gain: string;
  /** In percent of the money invested on average. Null if there was none. */
  percent: string | null;
  /** In percent a year, with interest on interest. Null for a span of about a year or less. */
  perYear: string | null;
}

export interface SpanReturn {
  /** The days of the two statements it is between. */
  from: string;
  to: string;
  missing: Missing[];
  /** Null if something is missing. */
  result: Result | null;
  /** What the imported documents say, also if something is missing. */
  income: string;
  fees: string;
  /** Null if something is missing. */
  feesPercent: string | null;
  /** The same for one year, if the span is longer. */
  feesPerYear: string | null;
  /** The largest gain first. Without a result for a security that another took the place of. */
  positions: { key: string; name: string; result: Result | null }[];
  /** The money invested, each amount times the days it was invested. */
  capitalDays: bigint;
}
export type YearlyReturn = SpanReturn & { year: string };

const ZERO = BigInt(0);
const DECIMALS = 8;
const YEAR = 365;
/** From one yearly statement to the next can be a little more than a year. */
const LONGER_THAN_A_YEAR = YEAR + 35;

/** Units with up to 8 decimals, as a bigint: never a JavaScript number. */
function toUnits(printed: string): bigint {
  const [whole = "", decimals = ""] = printed.replace("-", "").split(".");
  const units = BigInt(whole + decimals.padEnd(DECIMALS, "0"));
  return printed.startsWith("-") ? -units : units;
}

function fromUnits(units: bigint): string {
  const digits = String(units < ZERO ? -units : units).padStart(DECIMALS + 1, "0");
  const decimals = digits.slice(-DECIMALS).replace(/0+$/, "");
  return `${units < ZERO ? "-" : ""}${digits.slice(0, -DECIMALS)}${decimals && `.${decimals}`}`;
}

const sumOf = (amounts: Cents[]) => amounts.reduce((total, amount) => total + amount, ZERO);

/** In percent with two decimals, half a hundredth rounded away from zero. */
function percentOf(part: bigint, whole: bigint): string | null {
  if (whole <= ZERO) {
    return null;
  }
  const scaled = part * BigInt(10_000) * BigInt(2);
  return fromCents((scaled + (part < ZERO ? -whole : whole)) / (whole * BigInt(2)));
}

/** Money that went into the investments, or came out of them as a negative amount. */
function flowOf({ kind, amount, taxes }: ValuedTrade): Cents {
  if (amount === null || kind === "exchange_in" || kind === "exchange_out") {
    return ZERO;
  }
  return kind === "buy" || kind === "transfer_in" || kind === "fee" ? amount : -(amount + taxes);
}

/**
 * The yearly rate that turns all money put in, each amount from its day on, into what there is at the end (the
 * "internal rate of return"). Only a rate, so JavaScript numbers are precise enough.
 */
function yearlyRate(flows: { cents: Cents; days: number }[], after: Cents): string | null {
  const left = (rate: number) =>
    flows.reduce((total, { cents, days }) => total + Number(cents) * (1 + rate) ** (days / YEAR), 0) - Number(after);
  let [low, high] = [-0.9999, 100];
  if (left(low) > 0 || left(high) < 0) {
    return null;
  }
  for (let i = 0; i < 60; i++) {
    const middle = (low + high) / 2;
    [low, high] = left(middle) > 0 ? [low, middle] : [middle, high];
  }
  return fromCents(BigInt(Math.round(low * 10_000)));
}

/**
 * What was earned between two days, and the money invested on average: each amount counts for the days it was invested
 * (the "modified Dietz" method). It starts with the first purchase if there was nothing before, and ends with the last
 * sale if nothing is left.
 */
function measure(before: Cents, after: Cents, trades: ValuedTrade[], from: string, to: string) {
  const days = (wanted: TradeKind[]) =>
    trades
      .filter(({ kind }) => wanted.includes(kind))
      .map(({ day }) => day)
      .sort();
  const start = (before === ZERO ? days(["buy", "transfer_in"])[0] : null) ?? from;
  const end = (after === ZERO ? days(["sell", "transfer_out"]).at(-1) : null) ?? to;
  const span = Math.max(0, daysBetween(start, end));
  const invested = ({ day }: ValuedTrade) => BigInt(Math.min(span, Math.max(0, daysBetween(day, end))));
  const capitalDays = before * BigInt(span) + sumOf(trades.map((trade) => flowOf(trade) * invested(trade)));
  const gain = after - before - sumOf(trades.map(flowOf));
  const ofKind = (...wanted: TradeKind[]) =>
    sumOf(trades.filter(({ kind }) => wanted.includes(kind)).map((trade) => flowOf(trade)));
  const result: Result = {
    before: fromCents(before),
    after: fromCents(after),
    bought: fromCents(ofKind("buy", "transfer_in")),
    sold: fromCents(-ofKind("sell", "transfer_out")),
    income: fromCents(-ofKind("income")),
    custody: fromCents(ofKind("fee")),
    gain: fromCents(gain),
    percent: percentOf(gain * BigInt(span), capitalDays),
    perYear:
      span > LONGER_THAN_A_YEAR
        ? yearlyRate(
            [
              { cents: before, days: span },
              ...trades.map((trade) => ({ cents: flowOf(trade), days: Number(invested(trade)) })),
            ],
            after,
          )
        : null,
  };
  return {
    result,
    capitalDays,
    percentOfCapital: (part: Cents) => percentOf(part * BigInt(span), capitalDays),
    yearlyPercentOfCapital: (part: Cents) =>
      span > LONGER_THAN_A_YEAR ? percentOf(part * BigInt(YEAR), capitalDays) : null,
  };
}

interface Position {
  name: string;
  /** Null if the statement doesn't print them. */
  units: bigint | null;
  value: Cents;
}

/** By security. Cash isn't an investment, and has statements of its own or moves without any document. */
function positionsOf({ positions }: Snapshot): Map<string, Position> {
  const found = new Map<string, Position>();
  for (const position of positions.filter((each) => each.class !== "cash")) {
    const key = securityOf(position);
    const known = found.get(key) ?? { name: position.name, units: ZERO, value: ZERO };
    found.set(key, {
      name: known.name,
      units: known.units === null || position.units === null ? null : known.units + toUnits(position.units),
      value: known.value + toCents(position.value),
    });
  }
  return found;
}

interface SecurityReturn {
  key: string;
  name: string;
  missing: Missing[];
  /** Also if something is missing, and then it is wrong. Null if another security took its place. */
  result: Result | null;
  gain: Cents;
}

/** Each security between two statements, the largest gain first. */
function securitiesBetween(before: Snapshot, after: Snapshot, trades: ValuedTrade[]): SecurityReturn[] {
  const [held, left] = [positionsOf(before), positionsOf(after)];
  const ofSecurity = Map.groupBy(
    trades.filter(({ kind }) => kind !== "fee"),
    securityOf,
  );
  const found = [...new Set([...held.keys(), ...left.keys(), ...ofSecurity.keys()])].map((key): SecurityReturn => {
    const own = ofSecurity.get(key) ?? [];
    const none = { name: own[0]?.name ?? "", units: ZERO, value: ZERO };
    const [first, last] = [held.get(key) ?? none, left.get(key) ?? none];
    const name = last.name || first.name;
    const missing: Missing[] = own
      .filter(({ hasRate }) => !hasRate)
      .map((trade) => ({ kind: "rate", name: trade.name, day: trade.day }));
    const moved = own.find(({ kind, amount }) => kind.startsWith("transfer") && amount === null);
    if (moved) {
      missing.push({ kind: "transfer", name, day: moved.day });
    }
    if (first.units === null || last.units === null) {
      missing.push({ kind: "not_printed", name });
    } else {
      const change = own.reduce(
        (total, { kind, units }) => total + BigInt(UNITS_SIGN[kind]) * toUnits(units ?? "0"),
        ZERO,
      );
      if (first.units + change !== last.units) {
        missing.push({
          ...{ kind: "units", name, before: fromUnits(first.units), after: fromUnits(last.units) },
          expected: fromUnits(first.units + change),
        });
      }
    }
    // After a split it is still the same security; after a merger, its money is in another one.
    const isReplaced =
      own.some(({ kind }) => kind.startsWith("exchange")) && (first.units === ZERO || last.units === ZERO);
    const { result } = measure(first.value, last.value, own, before.day, after.day);
    return { key, name, missing, result: isReplaced ? null : result, gain: toCents(result.gain) };
  });
  return found.sort((a, b) => Number(b.gain - a.gain));
}

const during = (trades: ValuedTrade[], from: string, to: string) => trades.filter(({ day }) => day > from && day <= to);

function between(before: Snapshot, after: Snapshot, all: ValuedTrade[]): SpanReturn {
  const { day: from } = before;
  const { day: to } = after;
  const trades = during(all, from, to);
  const securities = securitiesBetween(before, after, trades);
  const missing: Missing[] = [
    ...trades
      .filter(({ kind, hasRate }) => kind === "fee" && !hasRate)
      .map(({ name, day }) => ({ kind: "rate" as const, name, day })),
    ...securities.flatMap((each) => each.missing),
  ];
  const totalOf = (some: Map<string, Position>) => sumOf([...some.values()].map(({ value }) => value));
  const { result, capitalDays, percentOfCapital, yearlyPercentOfCapital } = measure(
    totalOf(positionsOf(before)),
    totalOf(positionsOf(after)),
    trades,
    from,
    to,
  );
  const fees = sumOf(trades.map((trade) => trade.fees));
  const isComplete = missing.length === 0;
  return {
    ...{ from, to, missing },
    result: isComplete ? result : null,
    income: result.income,
    fees: fromCents(fees),
    feesPercent: isComplete ? percentOfCapital(fees) : null,
    feesPerYear: isComplete ? yearlyPercentOfCapital(fees) : null,
    positions: isComplete ? securities.map(({ key, name, result: own }) => ({ key, name, result: own })) : [],
    capitalDays,
  };
}

/** The statements a year is between, the newest first, with no day left out. */
function yearsOf(snapshots: Snapshot[]): { year: string; before: Snapshot; after: Snapshot }[] {
  const sorted = [...snapshots].sort((a, b) => a.day.localeCompare(b.day));
  const [first] = sorted;
  const ends = [...Map.groupBy(sorted, ({ day }) => day.slice(0, 4)).values()].flatMap((ofYear) => ofYear.at(-1) ?? []);
  const all = first && ends[0] && first.day < ends[0].day ? [first, ...ends] : ends;
  return all
    .slice(1)
    .flatMap((after, i) => {
      const before = all[i];
      return before ? [{ year: after.day.slice(0, 4), before, after }] : [];
    })
    .reverse();
}

/** The first statement and the latest. Null with fewer than two. */
function wholeOf(snapshots: Snapshot[]): { before: Snapshot; after: Snapshot } | null {
  const sorted = [...snapshots].sort((a, b) => a.day.localeCompare(b.day));
  const [before, after] = [sorted[0], sorted.at(-1)];
  return before && after && before.day < after.day ? { before, after } : null;
}

/**
 * What an account's investments earned and cost in each year, the newest first: from the last statement of the year
 * before to the last one of the year, or from the first there is. So no day is left out, and a year can be a little
 * longer or shorter.
 */
export const yearlyReturns = (snapshots: Snapshot[], trades: ValuedTrade[]): YearlyReturn[] =>
  yearsOf(snapshots).map(({ year, before, after }) => ({ ...between(before, after, trades), year }));

/** The same from the first statement to the latest. Null with fewer than two. */
export function wholeReturn(snapshots: Snapshot[], trades: ValuedTrade[]): SpanReturn | null {
  const whole = wholeOf(snapshots);
  return whole && between(whole.before, whole.after, trades);
}

/** One security in one span. */
export interface SecurityInSpan {
  /** A year, or "" for the whole time. */
  span: string;
  from: string;
  to: string;
  key: string;
  name: string;
  /** Null if something is missing. */
  result: Result | null;
}

/** Each security by itself, in each year and over the whole time: one with something missing doesn't keep out others. */
export function securityReturns(snapshots: Snapshot[], trades: ValuedTrade[]): SecurityInSpan[] {
  const whole = wholeOf(snapshots);
  const spans = [...(whole ? [{ year: "", ...whole }] : []), ...yearsOf(snapshots)];
  return spans.flatMap(({ year: span, before, after }) => {
    const [from, to] = [before.day, after.day];
    return securitiesBetween(before, after, during(trades, from, to)).flatMap(({ key, name, missing, result }) =>
      // One that another took the place of has no return of its own.
      result ? [{ ...{ span, from, to, key, name }, result: missing.length === 0 ? result : null }] : [],
    );
  });
}
