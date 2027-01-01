import type { ReactNode } from "react";
import { inOneCurrency, type Rates, type Sum, type TotalCurrency } from "@/lib/currency";
import { totals } from "@/lib/family";
import type { Messages } from "@/lib/i18n";
import { list } from "./styles";
import { Total } from "./Total";

/** Amounts together: in their own currency if there is only one, otherwise, or if `isConverted`, in the viewer's. */
export function TogetherIn({
  amounts,
  isConverted = new Set(amounts.map(({ currency }) => currency)).size > 1,
  currency,
  rates,
  messages,
}: {
  amounts: Sum[];
  isConverted?: boolean;
  currency: TotalCurrency;
  rates: Rates | null;
  messages: Messages;
}) {
  const converted = isConverted ? inOneCurrency([amounts], currency, rates) : null;
  return (
    <Total
      sums={totals(amounts.map((amount) => ({ currency: amount.currency, balance: amount.sum })))}
      converted={converted?.total ?? null}
      currency={currency}
      messages={messages}
    />
  );
}

/** One more figure below an amount, with its name before it. */
export function SmallFigure({ term, children }: { term: string; children: ReactNode }) {
  return (
    <span className="flex flex-wrap justify-end gap-x-2 text-sm text-rock-600">
      <span>{term}:</span> <span>{children}</span>
    </span>
  );
}

/** What property is worth, what is owed for it, and what is left. */
export function PropertyFigures({
  value,
  debts,
  isConverted = new Set([...value, ...debts].map(({ currency }) => currency)).size > 1,
  ...shared
}: {
  value: Sum[];
  debts: Sum[];
  isConverted?: boolean;
  currency: TotalCurrency;
  rates: Rates | null;
  messages: Messages;
}) {
  const { properties: texts } = shared.messages;
  const rows = [
    { term: texts.value, amounts: value },
    ...(debts.length > 0
      ? [
          { term: texts.mortgages, amounts: debts },
          { term: texts.left, amounts: [...value, ...debts] },
        ]
      : []),
  ];
  return (
    <dl className={list}>
      {rows.map(({ term, amounts }) => (
        <div key={term} className="flex justify-between gap-3 px-4 py-3 text-rock-900 last:font-bold">
          <dt className="min-w-0">{term}</dt>
          <dd className="shrink-0 text-right">
            <TogetherIn amounts={amounts} isConverted={isConverted} {...shared} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
