import type { Sum, TotalCurrency } from "@/lib/currency";
import type { Messages } from "@/lib/i18n";
import { Amount } from "./Amount";

/** Sums in one currency, with the original amounts below if there are others; or, if `converted` is null, each by itself. */
export function Total({
  sums,
  converted,
  currency,
  messages,
}: {
  sums: Sum[];
  converted: string | null;
  currency: TotalCurrency;
  messages: Messages;
}) {
  const originals = sums.map((sum) => (
    <span key={sum.currency} className="block">
      {converted !== null && `${messages.home.convertedFrom} `}
      <Amount amount={sum.sum} currency={sum.currency} messages={messages} />
    </span>
  ));
  if (converted === null) {
    return originals;
  }
  return (
    <>
      <span className="block">
        <Amount amount={converted} currency={currency} messages={messages} />
      </span>
      {sums.some((sum) => sum.currency !== currency) && (
        <span className="block text-sm font-normal text-rock-600">{originals}</span>
      )}
    </>
  );
}
