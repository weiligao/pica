import { fill, formatDay, formatFigure, type Messages } from "@/lib/i18n";
import { list } from "./styles";

/** The interest of a time deposit and its last day, as far as they are known. */
export function DepositFigures({
  terms: { rate, lastDay },
  messages,
}: {
  terms: { rate: string | null; lastDay: string | null };
  messages: Messages;
}) {
  const { timeDeposit: texts, loan } = messages;
  const rows = [
    rate !== null && { term: texts.rate, value: fill(loan.perYear, { rate: formatFigure(rate, messages) }) },
    lastDay !== null && { term: texts.lastDay, value: formatDay(lastDay, messages) },
  ].filter((row) => !!row);
  return (
    <dl className={list}>
      {rows.map(({ term, value }) => (
        <div key={term} className="flex justify-between gap-3 px-4 py-3 text-sm text-rock-900">
          <dt>{term}</dt>
          <dd className="text-right font-medium tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
