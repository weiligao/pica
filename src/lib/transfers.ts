import type { Category } from "./categories";
import { toCents } from "./import/amounts";

/** A payment, as far as it shows whether its money only moved between two of the family's accounts. */
export interface TransferSide {
  id: string;
  accountId: string;
  currency: string;
  day: string;
  amount: string;
  category: Category | null;
  /** Whether a person chose the category, for it or its payee. Otherwise it is only Claude's suggestion. */
  isChosen: boolean;
}

/** Banks book the two sides up to this many days apart, over a weekend with a holiday. */
export const MAX_DAYS_APART = 5;

const TRANSFERS: readonly (Category | null)[] = ["own_transfer", "family_transfer", "card_settlement"];
const isNamed = ({ category }: TransferSide) => TRANSFERS.includes(category);
const daysApart = (a: TransferSide, b: TransferSide) =>
  Math.abs(new Date(a.day).getTime() - new Date(b.day).getTime()) / (24 * 60 * 60 * 1000);

/**
 * Both sides of each transfer, each leading to the other: the same amount left one account and reached another within a
 * few days. As that can be chance, a category has to say so on one side, or be open on both. What a person chose
 * counts: with another category, a payment is none.
 */
export function findTransfers(payments: TransferSide[]): Map<string, string> {
  const byAmount = new Map<string, { out: TransferSide[]; in: TransferSide[] }>();
  for (const payment of payments) {
    const cents = toCents(payment.amount);
    if (cents === BigInt(0) || (payment.isChosen && !isNamed(payment))) {
      continue;
    }
    const isOut = cents < BigInt(0);
    const key = `${payment.currency} ${isOut ? -cents : cents}`;
    const same = byAmount.get(key) ?? { out: [], in: [] };
    same[isOut ? "out" : "in"].push(payment);
    byAmount.set(key, same);
  }

  const pairs = [...byAmount.values()].flatMap((same) =>
    same.out.flatMap((from) =>
      same.in
        .filter(
          (to) =>
            to.accountId !== from.accountId &&
            daysApart(from, to) <= MAX_DAYS_APART &&
            (isNamed(from) || isNamed(to) || (from.category === null && to.category === null)),
        )
        .map((to) => ({ from, to, named: Number(isNamed(from)) + Number(isNamed(to)), apart: daysApart(from, to) })),
    ),
  );
  // The surest first, as each payment belongs to one transfer. The rest only makes the order the same every time.
  pairs.sort(
    (a, b) =>
      b.named - a.named ||
      a.apart - b.apart ||
      a.from.day.localeCompare(b.from.day) ||
      a.from.id.localeCompare(b.from.id) ||
      a.to.id.localeCompare(b.to.id),
  );
  const found = new Map<string, string>();
  for (const { from, to } of pairs) {
    if (!found.has(from.id) && !found.has(to.id)) {
      found.set(from.id, to.id);
      found.set(to.id, from.id);
    }
  }
  return found;
}
