import { fill, formatAmount, type Messages } from "@/lib/i18n";
import type { Sum } from "@/lib/currency";
import { RowLink } from "./RowLink";

/** Why the total may still change, in one note: transfers with one side missing, and balances nobody has confirmed. */
export function Uncertain({
  oneSided,
  unconfirmed,
  amounts,
  messages: m,
}: {
  oneSided: number;
  unconfirmed: number;
  /** Of the unconfirmed balances, all in one currency if there is a rate. */
  amounts: Sum[];
  messages: Messages;
}) {
  const { home } = m;
  if (oneSided + unconfirmed === 0) {
    return null;
  }
  const amount = amounts.map(({ currency, sum }) => `${currency}\u00a0${formatAmount(sum, m)}`).join(" + ");
  return (
    <RowLink href={unconfirmed > 0 ? "/check" : "/check#one-sided"}>
      <span className="min-w-0 space-y-1 break-words">
        <span className="block">{home.uncertain}</span>{" "}
        {unconfirmed > 0 && (
          <span className="block text-sm font-normal text-rock-700">
            {fill(unconfirmed === 1 ? home.unconfirmedOne : home.unconfirmedMany, {
              count: String(unconfirmed),
              amount,
            })}
          </span>
        )}{" "}
        {oneSided > 0 && (
          <span className="block text-sm font-normal text-rock-700">
            {oneSided === 1 ? home.oneSidedOne : fill(home.oneSidedMany, { count: String(oneSided) })}
          </span>
        )}
      </span>
    </RowLink>
  );
}
