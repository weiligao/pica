/** What somebody wants to be told about an account's balance. */
import { toCents } from "./import/amounts";

export const ALERT_SIDES = ["below", "above"] as const;
export type AlertSide = (typeof ALERT_SIDES)[number];

interface BalanceAlert {
  side: AlertSide;
  /** In the account's currency. */
  amount: string;
  /** The day of the balance that somebody last said was in order. */
  seenDay: string | null;
  /** The latest one known. Null without a statement. */
  balance: string | null;
  balanceDay: string | null;
}

/** Whether the latest balance is past the limit, unless somebody already looked at this one. The next statement asks again. */
export function isReached({ side, amount, seenDay, balance, balanceDay }: BalanceAlert): boolean {
  if (balance === null || balanceDay === null || (seenDay !== null && balanceDay <= seenDay)) {
    return false;
  }
  const [is, limit] = [toCents(balance), toCents(amount)];
  return side === "below" ? is < limit : is > limit;
}
