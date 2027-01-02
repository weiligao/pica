import { daysBetween } from "./import/periods";

/**
 * What can happen in a depot. `income`: a dividend, a payout or interest. `transfer_…`: units that came from another
 * depot or went there. `exchange_…`: units that came or went by a split, a merger or the like, so nobody put money in.
 */
export const TRADE_KINDS = [
  "buy",
  "sell",
  "income",
  "fee",
  "transfer_in",
  "transfer_out",
  "exchange_in",
  "exchange_out",
] as const;
export type TradeKind = (typeof TRADE_KINDS)[number];

/** How a trade changes the number of units held. */
export const UNITS_SIGN: Record<TradeKind, -1 | 0 | 1> = {
  buy: 1,
  sell: -1,
  income: 0,
  fee: 0,
  transfer_in: 1,
  transfer_out: -1,
  exchange_in: 1,
  exchange_out: -1,
};

interface Repeatable {
  kind: TradeKind;
  day: string;
  name: string;
  isin: string | null;
  units: string | null;
  amount: string | null;
  amountCurrency: string;
  documentId: string;
  reference: string | null;
}

/** What says that two names or numbers are the same security. */
export const securityOf = ({ isin, name }: { isin: string | null; name: string }) => isin ?? name.toLowerCase();

/** A document can have the day of the trade, and another the day it was booked. */
const DAYS_APART = 7;

const isSame = (one: Repeatable, other: Repeatable) =>
  one.kind === other.kind &&
  securityOf(one) === securityOf(other) &&
  Number(one.units) === Number(other.units) &&
  one.amount === other.amount &&
  one.amountCurrency === other.amountCurrency &&
  Math.abs(daysBetween(one.day, other.day)) <= DAYS_APART &&
  // Each order has a number of its own.
  (one.reference === null || other.reference === null || one.reference === other.reference);

/** Each trade once, also if several documents have it. Two alike in one document are two trades. */
export function withoutRepeats<T extends Repeatable>(trades: T[]): T[] {
  const kept: { trade: T; documents: Set<string> }[] = [];
  for (const trade of trades) {
    const known = kept.find((each) => !each.documents.has(trade.documentId) && isSame(each.trade, trade));
    if (known) {
      known.documents.add(trade.documentId);
    } else {
      kept.push({ trade, documents: new Set([trade.documentId]) });
    }
  }
  return kept.map(({ trade }) => trade);
}
