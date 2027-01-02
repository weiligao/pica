"use client";

import Link from "next/link";
import { useState } from "react";
import { fill, formatAmount, formatDay, formatFigure, formatPeriod, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import type { Missing, Result, SpanReturn, YearlyReturn } from "@/lib/returns";
import { Amount } from "./Amount";
import { Disclosure } from "./Disclosure";
import { Explained } from "./Explained";
import { PeriodSelect } from "./PeriodSelect";
import { heading, hint, list, secondaryButton, textLink } from "./styles";
import { TradeLine, type TradeShown } from "./TradeLine";

const AT_ONCE = 20;

const isZero = (amount: string) => Number(amount) === 0;

function missingText(missing: Missing, messages: Messages): string {
  const text = messages.returns.missing[missing.kind];
  if (missing.kind === "units") {
    const { name, before, after, expected } = missing;
    const figure = (units: string) => formatFigure(units, messages);
    return fill(text, { name, before: figure(before), after: figure(after), expected: figure(expected) });
  }
  return fill(text, { name: missing.name, day: "day" in missing ? formatDay(missing.day, messages) : "" });
}

/** A gain or a loss, with its percentage below. Never by its sign or a color alone. */
export function Gain({
  result,
  currency,
  messages,
}: {
  result: Pick<Result, "gain" | "percent" | "perYear">;
  currency: string;
  messages: Messages;
}) {
  const { returns: texts } = messages;
  const isLoss = result.gain.startsWith("-");
  return (
    <span className="shrink-0 text-right">
      <span className="block font-medium text-rock-900">
        <span className="font-normal text-rock-600">{isLoss ? texts.loss : texts.gain}</span>{" "}
        <Amount amount={result.gain} currency={currency} messages={messages} />
      </span>{" "}
      {result.percent !== null && (
        <span className="block text-rock-600 tabular-nums">
          {fill(texts.percent, { percent: formatFigure(result.percent, messages) })}
        </span>
      )}{" "}
      {result.perYear !== null && (
        <span className="block text-rock-600 tabular-nums">
          {fill(texts.perYear, { percent: formatFigure(result.perYear, messages) })}
        </span>
      )}
    </span>
  );
}

function Span({ each, currency, messages }: { each: SpanReturn; currency: string; messages: Messages }) {
  const { returns: texts } = messages;
  const { from, to, missing, result, income, fees, feesPercent, feesPerYear, positions } = each;
  const period = formatPeriod({ firstDay: from, lastDay: to }, messages);
  const share = feesPerYear ?? feesPercent;
  const money = (amount: string) => `${currency} ${formatAmount(amount, messages)}`;
  const onDay = (text: string, day: string) => fill(text, { day: formatDay(day, messages) });
  const rows = [
    ...(result
      ? [
          [onDay(texts.before, from), result.before],
          [texts.bought, result.bought],
          [texts.sold, result.sold],
        ]
      : []),
    [texts.income, income],
    ...(result ? [[texts.custody, result.custody]] : []),
    ...(result ? [[onDay(texts.after, to), result.after]] : []),
  ].filter(([, amount], i, all) => !isZero(amount ?? "") || i === 0 || i === all.length - 1);
  return (
    <details>
      <summary className="cursor-pointer px-4 py-3 text-sm hover:bg-rock-100">
        <span className="inline-flex w-[calc(100%-1.25rem)] items-start justify-between gap-3 align-top">
          <span className="min-w-0">
            <span className="block font-medium text-rock-900">{period}</span>{" "}
            {!isZero(fees) && (
              <span className="block text-rock-600">
                {texts.fees}{" "}
                {share === null
                  ? money(fees)
                  : fill(feesPerYear === null ? texts.feesShare : texts.feesShareYearly, {
                      amount: money(fees),
                      percent: formatFigure(share, messages),
                    })}
              </span>
            )}{" "}
            {!result && <span className="block text-alert">{texts.incomplete}</span>}
          </span>
          {result && <Gain result={result} currency={currency} messages={messages} />}
        </span>
      </summary>
      <div className="space-y-4 px-4 pt-1 pb-4 text-sm text-rock-800">
        {missing.length > 0 && (
          <div className="space-y-2">
            <ul className="list-disc space-y-1 pl-5 break-words">
              {missing.map((some, i) => (
                <li key={i}>{missingText(some, messages)}</li>
              ))}
            </ul>
            <p>{texts.missingHint}</p>
          </div>
        )}
        <dl className="space-y-1">
          {rows.map(([term, amount]) => (
            <div key={term} className="flex justify-between gap-3">
              <dt>{term}</dt>
              <dd>
                <Amount amount={amount ?? ""} currency={currency} messages={messages} />
              </dd>
            </div>
          ))}
        </dl>
        {positions.length > 0 && (
          <div className="space-y-2">
            <h3 className="font-medium text-rock-900">{texts.positionsTitle}</h3>
            <ul className="space-y-2">
              {positions.map(({ key, name, result: own }) => (
                <li key={key} className="flex items-start justify-between gap-3">
                  <span className="min-w-0 break-words">{name}</span>
                  {own ? (
                    <Gain result={own} currency={currency} messages={messages} />
                  ) : (
                    <span className="text-right text-rock-600">{texts.replaced}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </details>
  );
}

/** What a depot earned and cost since its first statement or in one year, and its purchases, sales, payouts and fees. */
export function Returns({
  whole,
  years,
  trades,
  currency,
  messages,
}: {
  /** Null with a single statement. */
  whole: SpanReturn | null;
  years: YearlyReturn[];
  trades: (TradeShown & { documentId: string })[];
  currency: string;
  messages: Messages;
}) {
  const [count, setCount] = useState(AT_ONCE);
  const { returns: texts } = messages;
  const [chosen, setChosen] = useState("");
  const ofYear = years.find(({ year }) => year === chosen);
  const shown = ofYear ?? whole;
  const listed = ofYear ? trades.filter(({ day }) => day > ofYear.from && day <= ofYear.to) : trades;
  return (
    <section className="space-y-3">
      <h2 className={heading}>
        <Explained title={texts.title} closeLabel={messages.common.close}>
          <p>{texts.hint}</p>
          <p>{texts.spanHint}</p>
          <p>{texts.perYearHint}</p>
          <p>{texts.costsHint}</p>
          <p>{texts.incomeHint}</p>
        </Explained>
      </h2>
      {years.length > 1 && (
        <PeriodSelect
          years={years.map(({ year }) => year)}
          value={chosen}
          messages={messages}
          onChoose={(year) => {
            setChosen(year);
            setCount(AT_ONCE);
          }}
        />
      )}
      {shown ? (
        <div className={list}>
          <Span each={shown} currency={currency} messages={messages} />
        </div>
      ) : (
        <p className={hint}>{texts.tooFew}</p>
      )}
      {listed.length > 0 && (
        <Disclosure title={texts.tradesTitle}>
          <ul className="divide-y divide-rock-200 text-sm">
            {listed.slice(0, count).map((trade) => (
              <li key={trade.id} className="py-3 first:pt-0">
                <TradeLine trade={trade} messages={messages} />
                <Link
                  href={localePath(messages.locale, `/documents/${trade.documentId}`)}
                  prefetch={false}
                  className={`${textLink} inline-flex min-h-6 items-center`}
                >
                  {texts.toDocument}
                  <span className="sr-only">: {trade.name}</span>
                </Link>
              </li>
            ))}
          </ul>
          {listed.length > count && (
            <button type="button" className={secondaryButton} onClick={() => setCount(count + AT_ONCE)}>
              {texts.more}
            </button>
          )}
        </Disclosure>
      )}
    </section>
  );
}
