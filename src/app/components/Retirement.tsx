import type { AccountType } from "@/lib/accounts";
import { fill, formatAge, formatAmount, formatDay, formatFigure, type Messages } from "@/lib/i18n";
import { fromCents, toCents } from "@/lib/import/amounts";
import { byAge, perMonth, type PensionPer, type Scenario } from "@/lib/pensions";
import { Amount } from "./Amount";
import { Explained } from "./Explained";
import { PensionChart } from "./PensionChart";
import { heading, hint, list, textLink } from "./styles";

const TERMS = ["paidIn", "allowances", "interest"] as const;

/** What the value of a pension fund, a life insurance or a contract for retirement means, on a click. */
export function WorthTitle({ title, type, messages }: { title: string; type: AccountType; messages: Messages }) {
  const { worth } = messages.retirement;
  return (
    <Explained title={title} closeLabel={messages.common.close}>
      <p>{type === "pension_fund" || type === "life_insurance" ? worth[type] : worth.other}</p>
    </Explained>
  );
}

function Amounts({
  title,
  rows,
  note,
  currency,
  messages,
}: {
  title: string;
  rows: { label: string; amount: string }[];
  note?: string | undefined;
  currency: string;
  messages: Messages;
}) {
  return (
    <section className="space-y-3">
      <h2 className={heading}>{title}</h2>
      <dl className={list}>
        {rows.map(({ label, amount }) => (
          <div key={label} className="flex justify-between gap-3 px-4 py-3 text-sm text-rock-900">
            <dt>{label}</dt>
            <dd className="font-medium">
              <Amount amount={amount} currency={currency} messages={messages} />
            </dd>
          </div>
        ))}
      </dl>
      {note && <p className={hint}>{note}</p>}
    </section>
  );
}

/** What that value consists of, if the document says so, and how it changed in the year up to its day. */
export function Worth({
  value,
  terms,
  currency,
  messages,
}: {
  value: string;
  terms: Record<(typeof TERMS)[number] | "surplus", string | null> | null;
  currency: string;
  messages: Messages;
}) {
  const { retirement: texts } = messages;
  const surplus = terms?.surplus ?? null;
  const known = TERMS.flatMap((term) => {
    const amount = terms?.[term] ?? null;
    return amount === null ? [] : [{ label: texts.terms[term], amount }];
  });
  if (known.length === 0 && surplus === null) {
    return null;
  }
  return (
    <div className="space-y-10">
      {surplus !== null && (
        <Amounts
          title={texts.partsTitle}
          rows={[
            { label: texts.parts.surrender, amount: fromCents(toCents(value) - toCents(surplus)) },
            { label: texts.parts.surplus, amount: surplus },
          ]}
          note={texts.surplusHint}
          currency={currency}
          messages={messages}
        />
      )}
      {known.length > 0 && (
        <Amounts
          title={texts.termsTitle}
          rows={known}
          note={(terms?.allowances ?? null) === null ? undefined : texts.allowancesHint}
          currency={currency}
          messages={messages}
        />
      )}
    </div>
  );
}

interface Expected {
  id: string;
  /** Of the document that says so. */
  day: string;
  ageMonths: number;
  isRegularAge: boolean;
  scenario: Scenario;
  rate: string | null;
  pension: string | null;
  per: PensionPer | null;
  capital: string | null;
}

/** The pension or capital a document expects at each age, in each of its forecasts. */
export function ExpectedPensions({
  expected,
  currency,
  messages,
}: {
  expected: Expected[];
  currency: string;
  messages: Messages;
}) {
  const { retirement: texts } = messages;
  const [first] = expected;
  if (!first) {
    return null;
  }
  const money = (text: string, amount: string) =>
    fill(text, { amount: `${currency} ${formatAmount(amount, messages)}` });
  const hasChart = byAge(expected).forecasts.length > 0;
  const all = (
    <ul className={list}>
      {expected.map(({ id, ageMonths, scenario, rate, pension, per, capital }) => (
        <li key={id} className="flex flex-wrap justify-between gap-x-3 px-4 py-3 text-sm text-rock-900">
          <span>
            <span className="block">{formatAge(ageMonths, messages)}</span>{" "}
            {scenario !== "expected" && <span className="block text-rock-600">{texts.scenarios[scenario]}</span>}{" "}
            {rate !== null && (
              <span className="block text-rock-600">{fill(texts.rate, { rate: formatFigure(rate, messages) })}</span>
            )}
          </span>{" "}
          <span className="text-right tabular-nums">
            {pension !== null && per !== null && (
              <>
                <span className="block font-medium">{money(texts.perMonth, perMonth(pension, per))}</span>{" "}
                {per === "year" && <span className="block text-rock-600">{money(texts.perYear, pension)}</span>}{" "}
              </>
            )}
            {capital !== null && (
              <span className={`block ${pension === null ? "font-medium" : "text-rock-600"}`}>
                {money(texts.capital, capital)}
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
  return (
    <section className="space-y-3">
      <h2 className={heading}>
        <Explained title={texts.expectedTitle} closeLabel={messages.common.close}>
          <p>{fill(texts.expectedHint, { day: formatDay(first.day, messages) })}</p>
          {expected.some(({ pension, capital }) => pension !== null && capital !== null) && <p>{texts.eitherHint}</p>}
        </Explained>
      </h2>
      {hasChart ? (
        <>
          <PensionChart expected={expected} currency={currency} messages={messages} />
          <details>
            <summary className={`${textLink} cursor-pointer`}>{texts.chart.table}</summary>
            <div className="pt-3">{all}</div>
          </details>
        </>
      ) : (
        all
      )}
    </section>
  );
}
