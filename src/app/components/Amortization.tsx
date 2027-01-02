import { sinceStatement, type Change, type Extra, type Plan, type Repayment } from "@/lib/amortization";
import { fill, formatAmount, formatDay, formatPeriod, type Messages } from "@/lib/i18n";
import { fromCents } from "@/lib/import/amounts";
import { AmortizationPlans } from "./AmortizationPlans";
import { Explained } from "./Explained";
import { heading, list, textLink } from "./styles";

/** What documents show was paid back of a loan, and what is still to come by its plan. */
export function Amortization({
  accountId,
  currency,
  soFar,
  expected,
  plans,
  extras,
  terms,
  today,
  messages,
}: {
  accountId: string;
  currency: string;
  soFar: { since: string; total: string; changes: Change[] } | null;
  expected: Repayment[];
  plans: (Plan & { id: string })[];
  extras: (Extra & { id: string })[];
  terms: { rate: string | null; fixedUntil: string | null } | null;
  today: string;
  messages: Messages;
}) {
  const { amortization: texts } = messages;
  const money = (amount: string) => `${currency} ${formatAmount(amount, messages)}`;
  const day = (date: string) => formatDay(date, messages);
  const { due, next } = sinceStatement(expected, today);
  const last = expected.at(-1);
  const rows = [
    soFar && { term: texts.soFar, value: money(soFar.total), note: fill(texts.since, { date: day(soFar.since) }) },
    due && {
      term: texts.due,
      value: money(fromCents(due.repaid)),
      note: due.firstDay === due.lastDay ? day(due.lastDay) : formatPeriod(due, messages),
    },
    next && { term: texts.next, value: money(fromCents(next.repaid)), note: day(next.day) },
    last && { term: texts.end, value: money(fromCents(last.debt)), note: day(last.day) },
  ].filter((row) => !!row);
  return (
    <section className="space-y-3">
      <h2 className={heading}>
        <Explained title={texts.title} closeLabel={messages.common.close}>
          <p>{texts.hint}</p>
        </Explained>
      </h2>
      {rows.length > 0 && (
        <dl className={list}>
          {rows.map(({ term, value, note }) => (
            <div key={term} className="flex justify-between gap-3 px-4 py-3 text-sm text-rock-900">
              <dt>
                <span className="block">{term}</span> <span className="block text-rock-600">{note}</span>
              </dt>
              <dd className="shrink-0 text-right font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {soFar && soFar.changes.length > 0 && (
        <details>
          <summary className={`${textLink} cursor-pointer`}>{texts.all}</summary>
          <ul className={`${list} mt-3`}>
            {soFar.changes.map(({ from, to, repaid }) => (
              <li key={to} className="flex justify-between gap-3 px-4 py-3 text-sm text-rock-900">
                <span>
                  <span className="block">{repaid.startsWith("-") ? texts.increased : texts.repaid}</span>{" "}
                  <span className="block text-rock-600">{fill(texts.between, { from: day(from), to: day(to) })}</span>
                </span>{" "}
                <span className="shrink-0 text-right font-medium tabular-nums">{money(repaid.replace("-", ""))}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <AmortizationPlans
        accountId={accountId}
        currency={currency}
        plans={plans}
        extras={extras}
        rate={terms?.rate ?? null}
        fixedUntil={terms?.fixedUntil ?? null}
        messages={messages}
      />
    </section>
  );
}
