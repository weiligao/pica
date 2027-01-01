import { formatAmount, type Messages } from "@/lib/i18n";

/** An amount with its currency, its digits aligned with those above and below. */
export function Amount({ amount, currency, messages }: { amount: string; currency?: string; messages: Messages }) {
  return (
    <span className="whitespace-nowrap tabular-nums">
      {currency && `${currency} `}
      {formatAmount(amount, messages)}
    </span>
  );
}
