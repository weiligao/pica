/** Which payment paid what a loan's document asks for, as the payment doesn't say how much of it is interest. */
import { toCents } from "./import/amounts";

/** What a document of a loan asks for, and by when. */
export interface Notice {
  currency: string;
  interest: string;
  /** With repayment and fees, if the document says. */
  amountDue: string | null;
  dueDay: string;
}

/** Somebody can pay a bill early or late. Less than half a month, so that a monthly one isn't taken for the next. */
const MAX_DAYS_FROM_DUE = 14;
const daysApart = (a: string, b: string) =>
  Math.abs(new Date(a).getTime() - new Date(b).getTime()) / (24 * 60 * 60 * 1000);

/** The document each payment paid, by the payment's ID: the same amount, the nearest day first, each only once. */
export function paidNotices<N extends Notice>(
  payments: { id: string; day: string; amount: string; currency: string }[],
  notices: N[],
): Map<string, N> {
  const pairs = notices.flatMap((notice) =>
    payments
      .filter(
        ({ amount, currency, day }) =>
          currency === notice.currency &&
          [notice.interest, notice.amountDue].some((due) => due !== null && toCents(due) === -toCents(amount)) &&
          daysApart(day, notice.dueDay) <= MAX_DAYS_FROM_DUE,
      )
      .map(({ id, day }) => ({ id, notice, apart: daysApart(day, notice.dueDay) })),
  );
  const found = new Map<string, N>();
  const paid = new Set<N>();
  for (const { id, notice } of pairs.sort((a, b) => a.apart - b.apart || a.id.localeCompare(b.id))) {
    if (!found.has(id) && !paid.has(notice)) {
      found.set(id, notice);
      paid.add(notice);
    }
  }
  return found;
}
