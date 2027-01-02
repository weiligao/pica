"use client";

import Link from "next/link";
import { useState } from "react";
import { fill, formatPeriod, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { toCents } from "@/lib/import/amounts";
import type { PriceGains } from "@/lib/price-gains";
import type { Result, SecurityInSpan } from "@/lib/returns";
import { Amount } from "./Amount";
import { Explained } from "./Explained";
import { PeriodSelect } from "./PeriodSelect";
import { Gain } from "./Returns";
import { heading, hint, list, secondaryButton, textLink } from "./styles";

/** So many of the best and as many of the worst, unless there are hardly more. */
const AT_EACH_END = 5;

type Security = SecurityInSpan & {
  account: { id: string; line: string; holderId: string | null };
  gains: PriceGains | null;
};
type Ranked = Security & { result: Result & { percent: string } };

const isRanked = (security: Security): security is Ranked => typeof security.result?.percent === "string";

function Row({ security, currency, messages }: { security: Ranked; currency: string; messages: Messages }) {
  const { ranking: texts, returns } = messages;
  const { name, account, from, to, result, gains } = security;
  const byPrice = gains
    ? ([
        [texts.realized, gains.realized],
        [texts.unrealized, gains.unrealized],
      ] as const)
    : [];
  return (
    <li>
      <details>
        <summary className="cursor-pointer px-4 py-3 text-sm hover:bg-rock-100">
          <span className="inline-flex w-[calc(100%-1.25rem)] items-start justify-between gap-3 align-top">
            <span className="min-w-0 break-words">
              <span className="block font-medium text-rock-900">{name}</span>{" "}
              <span className="block text-rock-600">{account.line}</span>
            </span>
            <Gain result={result} currency={currency} messages={messages} />
          </span>
        </summary>
        <div className="space-y-3 px-4 pt-1 pb-4 text-sm text-rock-800">
          <p>{formatPeriod({ firstDay: from, lastDay: to }, messages)}</p>
          {Number(result.income) !== 0 && (
            <dl>
              <div className="flex justify-between gap-3">
                <dt>{returns.income}</dt>
                <dd>
                  <Amount amount={result.income} currency={currency} messages={messages} />
                </dd>
              </div>
            </dl>
          )}
          {gains && (
            <div className="space-y-1">
              <h4 className="font-medium text-rock-900">{texts.since}</h4>
              <dl className="space-y-1">
                {byPrice.map(
                  ([term, amount]) =>
                    amount !== null && (
                      <div key={term} className="flex justify-between gap-3">
                        <dt>{term}</dt>
                        <dd>
                          <Amount amount={amount} currency={gains.currency} messages={messages} />
                        </dd>
                      </div>
                    ),
                )}
              </dl>
              {gains.isIncomplete && <p>{texts.unknownCost}</p>}
            </div>
          )}
          <p>
            <Link
              href={localePath(messages.locale, `/accounts/${account.id}`)}
              prefetch={false}
              className={`${textLink} inline-flex min-h-6 items-center`}
            >
              {texts.toDepot}
              <span className="sr-only">: {account.line}</span>
            </Link>
          </p>
        </div>
      </details>
    </li>
  );
}

/** All securities by their return, in one year or over the whole time: the best and the worst first. */
export function SecurityRanking({
  securities,
  currency,
  messages,
}: {
  securities: Security[];
  currency: string;
  messages: Messages;
}) {
  const [year, setYear] = useState("");
  const [isWhole, setIsWhole] = useState(false);
  const { ranking: texts } = messages;
  const years = [...new Set(securities.map(({ span }) => span))].filter(Boolean).sort().reverse();
  // Another person may not have the year.
  const chosen = years.includes(year) ? year : "";
  const inSpan = securities.filter(({ span }) => span === chosen);
  const ranked = inSpan
    .filter(isRanked)
    .sort((a, b) => Number(toCents(b.result.percent) - toCents(a.result.percent)) || a.name.localeCompare(b.name));
  const without = inSpan.filter(({ result }) => result === null);
  if (securities.length === 0) {
    return null;
  }
  const hasEnds = ranked.length > 2 * AT_EACH_END;
  const rows = (some: Ranked[]) => (
    <ul className={list}>
      {some.map((security) => (
        <Row
          key={`${security.account.id} ${security.key}`}
          security={security}
          currency={currency}
          messages={messages}
        />
      ))}
    </ul>
  );
  return (
    <section className="space-y-3">
      <h2 className={heading}>
        <Explained title={texts.title} closeLabel={messages.common.close}>
          <p>{texts.hint}</p>
          <p>{fill(texts.currencyHint, { currency })}</p>
          <p>{texts.gainsHint}</p>
          <p>{texts.daysHint}</p>
        </Explained>
      </h2>
      {years.length > 1 && <PeriodSelect years={years} value={chosen} messages={messages} onChoose={setYear} />}
      {ranked.length === 0 && <p className={hint}>{texts.none}</p>}
      {ranked.length > 0 && (!hasEnds || isWhole) && rows(ranked)}
      {hasEnds && !isWhole && (
        <>
          <h3 className="font-medium text-rock-900">{texts.best}</h3>
          {rows(ranked.slice(0, AT_EACH_END))}
          <h3 className="font-medium text-rock-900">{texts.worst}</h3>
          {rows(ranked.slice(-AT_EACH_END).reverse())}
        </>
      )}
      {hasEnds && (
        <button type="button" className={secondaryButton} onClick={() => setIsWhole(!isWhole)}>
          {isWhole ? texts.fewer : fill(texts.all, { count: String(ranked.length) })}
        </button>
      )}
      {without.length > 0 && (
        <details className="text-sm text-rock-800">
          <summary className="cursor-pointer py-1">{fill(texts.without, { count: String(without.length) })}</summary>
          <ul className="list-disc space-y-1 py-1 pl-5 break-words">
            {without.map(({ key, name, account }) => (
              <li key={`${account.id} ${key}`}>
                {name}, {account.line}
              </li>
            ))}
          </ul>
          <p>{texts.withoutHint}</p>
        </details>
      )}
    </section>
  );
}
