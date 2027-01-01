import { isLoan, type AccountType } from "./accounts";
import type { Category } from "./categories";
import { convert, type Rates, type Sum, type TotalCurrency } from "./currency";
import { totals } from "./family";
import { fromCents, toCents, type Cents } from "./import/amounts";

/** Accounts for money that can be spent. Paying into any other, such as a pension account, is money out. */
const CASH_ACCOUNTS: readonly AccountType[] = ["everyday", "savings", "time_deposit", "card", "other"];
export const isCash = (type: AccountType) => CASH_ACCOUNTS.includes(type);

/** Which accounts are looked at: some, those of some people, or the whole family's. */
export type Scope = "accounts" | "people" | "family";

/**
 * Whether a payment only moved money between the accounts looked at, and so is neither money in nor out. `other` is the
 * account on the other side, if Pica knows it; if not, the category decides. What a loan's account lists is no flow
 * either, unless only chosen accounts are looked at: its interest and repayments are money out where they are paid from.
 */
export function onlyMoves(
  { amount, category, type }: { amount: string; category: Category | null; type: AccountType },
  scope: Scope,
  other?: { type: AccountType; isInScope: boolean },
): boolean {
  if (isLoan(type) && scope !== "accounts") {
    return true;
  }
  if (other) {
    return other.isInScope && !(isCash(type) && !isCash(other.type));
  }
  if (scope === "accounts") {
    return false;
  }
  if (category === "card_settlement") {
    // Of a card that Pica doesn't have, the bill is all there is to see. On the card itself it is never income.
    return type === "card" && toCents(amount) > BigInt(0);
  }
  return category === "own_transfer" || (category === "family_transfer" && scope === "family");
}

/** An amount in one currency, or null if a rate is missing, with the original sums. */
interface Flow {
  converted: string | null;
  sums: Sum[];
}

export interface Flows {
  currency: TotalCurrency;
  in: Flow;
  out: Flow;
  /** What is left: in and out together. */
  both: Flow;
}

/**
 * Each payment converted with the rate of its day or of the last day before it, and rounded, so that everything shown
 * adds up; null without a rate. `rates` are in order, the oldest first.
 */
export const inCurrency = <P extends Sum & { day: string }>(payments: P[], currency: TotalCurrency, rates: Rates[]) =>
  payments.map((payment) => ({
    ...payment,
    cents:
      payment.currency === currency
        ? toCents(payment.sum)
        : convert(payment, currency, rates.findLast(({ day }) => day <= payment.day) ?? null),
  }));

/** Money in and out, of payments from `inCurrency`. */
export function flowsOf(converted: (Sum & { cents: Cents | null })[], currency: TotalCurrency): Flows {
  const flow = (some: typeof converted): Flow => {
    const cents = some.map((payment) => payment.cents).filter((each): each is Cents => each !== null);
    return {
      converted: cents.length < some.length ? null : fromCents(cents.reduce((sum, each) => sum + each, BigInt(0))),
      sums: totals(some.map((payment) => ({ currency: payment.currency, balance: payment.sum }))).sort((a, b) =>
        a.currency.localeCompare(b.currency),
      ),
    };
  };
  return {
    currency,
    in: flow(converted.filter(({ sum }) => toCents(sum) > BigInt(0))),
    out: flow(converted.filter(({ sum }) => toCents(sum) < BigInt(0))),
    both: flow(converted),
  };
}
