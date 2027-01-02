import { fill, formatAmount, formatDay, formatFigure, type Messages } from "@/lib/i18n";
import type { TradeKind } from "@/lib/trades";
import { Amount } from "./Amount";

export interface TradeShown {
  id: string;
  kind: TradeKind;
  day: string;
  name: string;
  units: string | null;
  price: string | null;
  currency: string;
  isPriceInPercent: boolean;
  amount: string | null;
  amountCurrency: string;
  fees: string;
  swissTax: string;
  otherTax: string;
}

/** One purchase, sale, payout or fee, as its document has it. */
export function TradeLine({ trade, messages }: { trade: TradeShown; messages: Messages }) {
  const { returns: texts, holdings } = messages;
  const { kind, day, name, units, price, currency, isPriceInPercent, amount, amountCurrency, fees } = trade;
  const taxes = [trade.swissTax, trade.otherTax].filter((tax) => Number(tax) !== 0);
  const money = (value: string) => `${amountCurrency} ${formatAmount(value, messages)}`;
  const priced =
    units !== null && price !== null
      ? fill(isPriceInPercent ? holdings.inPercent : holdings.priced, {
          currency,
          units: formatFigure(units, messages),
          price: formatFigure(price, messages),
        })
      : units !== null && fill(texts.units, { units: formatFigure(units, messages) });
  const details = [
    `${texts.kinds[kind]}, ${formatDay(day, messages)}`,
    priced,
    [
      ...(kind !== "fee" && Number(fees) !== 0 ? [fill(texts.ofWhich, { fees: money(fees) })] : []),
      ...(taxes.length > 0 ? [fill(texts.taxes, { taxes: taxes.map(money).join(" + ") })] : []),
    ].join(", "),
  ].filter((detail) => !!detail);
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="min-w-0 break-words">
        <span className="block font-medium text-rock-900">{name}</span>{" "}
        {details.map((detail) => (
          <span key={String(detail)} className="block text-rock-600">
            {detail}{" "}
          </span>
        ))}
      </span>
      {amount !== null && (
        <span className="font-medium text-rock-900">
          <Amount amount={amount} currency={amountCurrency} messages={messages} />
        </span>
      )}
    </div>
  );
}
