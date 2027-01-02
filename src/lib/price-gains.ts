/** What a security gained by its price alone, in its own currency: what was sold apart from what is still held. */
import { fromCents } from "./import/amounts";
import { securityOf, UNITS_SIGN, type TradeKind } from "./trades";

interface Priced {
  name: string;
  isin: string | null;
  units: string | null;
  /** Of one, or in percent of the nominal value. */
  price: string | null;
  currency: string;
  isPriceInPercent: boolean;
}
export interface PricedSnapshot {
  day: string;
  /** `purchasePrice`: what one cost, if the statement prints it. */
  positions: (Priced & { purchasePrice: string | null })[];
}
export type PricedTrade = Priced & { kind: TradeKind; day: string };

/** Before fees, taxes and exchange rates, and without dividends. */
export interface PriceGains {
  currency: string;
  /** Of what was sold, compared with what it cost on average. Null if nothing was sold, or if that isn't known. */
  realized: string | null;
  /** Of what the latest statement has. Null if nothing is left, or if it isn't known what that cost. */
  unrealized: string | null;
  /** Whether something was sold or is held of which nobody knows what it cost. */
  isIncomplete: boolean;
}

const ZERO = BigInt(0);
const TWO = BigInt(2);
const DECIMALS = 8;
/** Units and price have 8 decimals each, and an amount 2. */
const TO_CENTS = BigInt(10) ** BigInt(2 * DECIMALS - 2);

/** With 8 decimals, as a bigint: never a JavaScript number. */
function exact(figure: string): bigint {
  const [whole = "", decimals = ""] = figure.replace("-", "").split(".");
  const value = BigInt(whole + decimals.padEnd(DECIMALS, "0"));
  return figure.startsWith("-") ? -value : value;
}
const amountOf = (units: bigint, price: string, isInPercent: boolean) =>
  (units * exact(price)) / BigInt(isInPercent ? 100 : 1);
const toAmount = (value: bigint) => fromCents((value + (value < ZERO ? -TO_CENTS : TO_CENTS) / TWO) / TO_CENTS);

interface Held {
  units: bigint;
  cost: bigint;
  realized: bigint;
}

/** Null if a price is missing, or if the units aren't those of every statement on the way. */
function replay(start: Held, trades: PricedTrade[], held: { day: string; units: bigint | null }[]): Held | null {
  let [{ units, cost, realized }, left] = [start, held];
  const fits = (until: string | null) => {
    const passed = left.filter(({ day }) => until === null || day < until);
    left = left.slice(passed.length);
    return passed.every((each) => each.units === units);
  };
  for (const trade of trades) {
    const change = exact(trade.units ?? "0");
    if (!fits(trade.day)) {
      return null;
    }
    if (trade.kind === "buy") {
      if (trade.price === null) {
        return null;
      }
      cost += amountOf(change, trade.price, trade.isPriceInPercent);
    } else if (trade.kind === "sell" || trade.kind === "transfer_out") {
      if (change > units || units === ZERO) {
        return null;
      }
      const costOfThese = (cost * change) / units;
      cost -= costOfThese;
      if (trade.kind === "sell") {
        if (trade.price === null) {
          return null;
        }
        realized += amountOf(change, trade.price, trade.isPriceInPercent) - costOfThese;
      }
    } else if (trade.kind === "transfer_in" || units === ZERO || (trade.kind === "exchange_out" && change >= units)) {
      // What it cost is known in another depot, or belongs to another security. After a split, the cost stays.
      return null;
    }
    units += BigInt(UNITS_SIGN[trade.kind]) * change;
  }
  return fits(null) ? { units, cost, realized } : null;
}

const byDay = (a: { day: string }, b: { day: string }) => a.day.localeCompare(b.day);

/**
 * By security (`securityOf`), up to the latest statement. What was sold cost the average of all held until then. It
 * starts with the first purchase, or else with what the first statement prints as the purchase price.
 */
export function priceGains(snapshots: PricedSnapshot[], trades: PricedTrade[]): Map<string, PriceGains> {
  const sorted = [...snapshots].sort(byDay);
  const latest = sorted.at(-1);
  const found = new Map<string, PriceGains>();
  if (!latest) {
    return found;
  }
  const ofSecurity = Map.groupBy(
    trades.filter(({ kind, day }) => UNITS_SIGN[kind] !== 0 && day <= latest.day).sort(byDay),
    securityOf,
  );
  const keys = new Set([...sorted.flatMap(({ positions }) => positions.map(securityOf)), ...ofSecurity.keys()]);
  for (const key of keys) {
    const own = ofSecurity.get(key) ?? [];
    const held = sorted.map(({ day, positions }) => {
      const lines = positions.filter((position) => securityOf(position) === key);
      const units = lines.some((line) => line.units === null)
        ? null
        : lines.reduce((sum, line) => sum + exact(line.units ?? "0"), ZERO);
      return { day, lines, units };
    });
    const last = held.at(-1);
    const currencies = new Set([...own, ...held.flatMap(({ lines }) => lines)].map(({ currency }) => currency));
    const [currency] = currencies;
    if (!last || currency === undefined) {
      continue;
    }
    const isSold = own.some(({ kind }) => kind === "sell");
    const isHeld = last.lines.length > 0;
    /** What all lines of a statement cost, if it prints that. */
    const printedCost = (lines: PricedSnapshot["positions"]) =>
      lines.every(({ units, purchasePrice }) => units !== null && purchasePrice !== null)
        ? lines.reduce(
            (sum, line) => sum + amountOf(exact(line.units ?? "0"), line.purchasePrice ?? "0", line.isPriceInPercent),
            ZERO,
          )
        : null;
    const replayed = () => {
      const nothing = { units: ZERO, cost: ZERO, realized: ZERO };
      const all = replay(nothing, own, held);
      const first = held.find(({ lines }) => lines.length > 0);
      const cost = first ? printedCost(first.lines) : null;
      const units = first?.units ?? null;
      if (all || !first || units === null || cost === null) {
        return all;
      }
      // Sales before it aren't in the result, so it only counts without any.
      const [before, after] = [own.filter(({ day }) => day <= first.day), own.filter(({ day }) => day > first.day)];
      return before.some(({ kind }) => kind === "sell")
        ? null
        : replay(
            { units, cost, realized: ZERO },
            after,
            held.filter(({ day }) => day > first.day),
          );
    };
    const isOneCurrency = currencies.size === 1;
    const result = isOneCurrency ? replayed() : null;
    const cost = result?.cost ?? (isOneCurrency ? printedCost(last.lines) : null);
    const worth = last.lines.every(({ units, price }) => units !== null && price !== null)
      ? last.lines.reduce(
          (sum, line) => sum + amountOf(exact(line.units ?? "0"), line.price ?? "0", line.isPriceInPercent),
          ZERO,
        )
      : null;
    const realized = isSold && result ? toAmount(result.realized) : null;
    const unrealized = isHeld && worth !== null && cost !== null ? toAmount(worth - cost) : null;
    found.set(key, {
      ...{ currency, realized, unrealized },
      isIncomplete: (isSold && realized === null) || (isHeld && unrealized === null),
    });
  }
  return found;
}
