import { countsInTotal, type AccountType } from "@/lib/accounts";
import { fill, formatAmount, formatDay, formatFigure, formatPeriod, type Messages } from "@/lib/i18n";
import { partOfDebt, type RateKind } from "@/lib/loans";
import { Explained } from "./Explained";
import { heading, list } from "./styles";

/** What the debt of a loan means, on a click. */
export function DebtTitle({ title, type, messages }: { title: string; type: AccountType; messages: Messages }) {
  const { loan: texts } = messages;
  return (
    <Explained title={title} closeLabel={messages.common.close}>
      <p>{texts.debtHint}</p>
      {!countsInTotal({ type }) && <p>{texts.notCounted}</p>}
    </Explained>
  );
}

/** What a document says about a loan besides the debt, and who owes it. */
export function Loan({
  loan: { terms, borrowers },
  debt,
  currency,
  messages,
}: {
  loan: {
    terms:
      | (Partial<
          Record<
            | "rate"
            | "margin"
            | "fixedUntil"
            | "interest"
            | "interestFrom"
            | "interestTo"
            | "repayment"
            | "fees"
            | "amountDue"
            | "dueDay",
            string | null
          >
        > & { rateKind?: RateKind | null })
      | null;
    borrowers: { id: string; name: string; numerator: number | null; denominator: number | null }[];
  };
  debt: string;
  currency: string;
  messages: Messages;
}) {
  const { loan: texts } = messages;
  const money = (amount: string) => `${currency} ${formatAmount(amount, messages)}`;
  const { rate, rateKind, margin, fixedUntil, interest, interestFrom, interestTo, repayment, fees, amountDue, dueDay } =
    terms ?? {};
  const rows = [
    rateKind && {
      term: texts.rateKind,
      value: texts.rateKinds[rateKind],
      hint: texts.rateKindHints[rateKind],
    },
    rate && { term: texts.rate, value: fill(texts.perYear, { rate: formatFigure(rate, messages) }) },
    margin && { term: texts.margin, value: fill(texts.perYear, { rate: formatFigure(margin, messages) }) },
    fixedUntil && { term: texts.fixedUntil, value: formatDay(fixedUntil, messages) },
    interest && {
      term: texts.interest,
      value: money(interest),
      note: interestFrom && interestTo && formatPeriod({ firstDay: interestFrom, lastDay: interestTo }, messages),
    },
    repayment && { term: texts.repayment, value: money(repayment) },
    fees && { term: texts.fees, value: money(fees) },
    amountDue && { term: texts.amountDue, value: money(amountDue) },
    dueDay && { term: texts.dueDay, value: formatDay(dueDay, messages) },
  ].filter((row) => !!row);
  return (
    <>
      {rows.length > 0 && (
        <section className="space-y-3">
          <h2 className={heading}>{texts.title}</h2>
          <dl className={list}>
            {rows.map(({ term, value, note, hint }) => (
              <div key={term} className="flex justify-between gap-3 px-4 py-3 text-sm text-rock-900">
                <dt>
                  <span className="block">
                    {hint ? (
                      <Explained title={term} closeLabel={messages.common.close}>
                        <p>{hint}</p>
                      </Explained>
                    ) : (
                      term
                    )}
                  </span>{" "}
                  {note && <span className="block text-rock-600">{note}</span>}
                </dt>
                <dd className="text-right font-medium tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {borrowers.length > 0 && (
        <section className="space-y-3">
          <h2 className={heading}>
            <Explained title={texts.borrowers} closeLabel={messages.common.close}>
              <p>{texts.borrowersHint}</p>
            </Explained>
          </h2>
          <ul className={list}>
            {borrowers.map(({ id, name, numerator, denominator }) => {
              const part = numerator && denominator ? partOfDebt(debt, { numerator, denominator }) : null;
              return (
                <li key={id} className="flex justify-between gap-3 px-4 py-3 text-sm text-rock-900">
                  <span className="min-w-0 break-words">{name}</span>{" "}
                  {part && (
                    <span className="shrink-0 text-right tabular-nums">
                      <span className="block font-medium">
                        {fill(texts.share, { share: formatFigure(part.percent, messages) })}
                      </span>{" "}
                      <span className="block text-rock-600">{money(part.amount)}</span>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
