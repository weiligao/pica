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

export const TRANSFERS: Category[] = ["own_transfer", "family_transfer", "card_settlement"];
const isNamed = ({ category }: TransferSide) => category !== null && TRANSFERS.includes(category);
const daysApart = (a: { day: string }, b: { day: string }) =>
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

/** An account, and the last day its statements say something about. */
interface Known {
  id: string;
  type: string;
  lastDigits: string;
  currency: string;
  balanceDay: string | null;
}

/**
 * Payments to or from another of the family's accounts whose statements don't go that far yet, so that the money counts
 * on one side only. The text has to name that account's number. Money put into a time deposit always comes from another
 * account, so there it can be any of them, and `other` is null. `paired`: payments whose other side is known.
 */
export function oneSided<P extends TransferSide & { text: string }, A extends Known>(
  payments: P[],
  accounts: A[],
  paired: { has: (paymentId: string) => boolean },
): { payment: P; other: A | null }[] {
  const types = new Map(accounts.map(({ id, type }) => [id, type]));
  return payments.flatMap((payment): { payment: P; other: A | null }[] => {
    if (paired.has(payment.id) || (payment.category !== null && !isNamed(payment))) {
      return [];
    }
    const others = accounts.filter(({ id, currency }) => id !== payment.accountId && currency === payment.currency);
    const isBehind = ({ balanceDay }: A) =>
      balanceDay === null || balanceDay < payment.day || daysApart({ day: balanceDay }, payment) < MAX_DAYS_APART;
    const named = others.filter(
      ({ lastDigits }) => lastDigits !== "" && new RegExp(`(?<!\\d)${lastDigits}(?!\\d)`).test(payment.text),
    );
    const [other] = named;
    if (other) {
      return named.length === 1 && isBehind(other) ? [{ payment, other }] : [];
    }
    const isPutAside = types.get(payment.accountId) === "time_deposit" && !payment.amount.startsWith("-");
    return isPutAside && others.some(isBehind) ? [{ payment, other: null }] : [];
  });
}
