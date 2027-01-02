"use client";

import { useState } from "react";
import type { KindReturn } from "@/lib/asset-returns";
import { fill, formatPeriod, type Messages } from "@/lib/i18n";
import { Amount } from "./Amount";
import { Explained } from "./Explained";
import { PeriodSelect } from "./PeriodSelect";
import { Gain } from "./Returns";
import { heading, hint, list } from "./styles";

/** What each kind of asset earned in a year, the highest return first. */
export function AssetComparison({
  years,
  currency,
  messages,
}: {
  /** The newest first. */
  years: { year: string; kinds: KindReturn[]; without: { id: string; name: string }[] }[];
  currency: string;
  messages: Messages;
}) {
  const [year, setYear] = useState("");
  const { comparison: texts, accountTypes, assets } = messages;
  const shown = years.find((each) => each.year === year) ?? years[0];
  if (!shown) {
    return null;
  }
  return (
    <section className="space-y-3">
      <h2 className={heading}>
        <Explained title={texts.title} closeLabel={messages.common.close}>
          <p>{texts.hint}</p>
          <p>{texts.kindsHint}</p>
          <p>{texts.propertyHint}</p>
          <p>{fill(texts.currencyHint, { currency })}</p>
        </Explained>
      </h2>
      <PeriodSelect
        years={years.map((each) => each.year)}
        value={shown.year}
        hasWhole={false}
        messages={messages}
        onChoose={setYear}
      />
      {shown.kinds.length === 0 ? (
        <p className={hint}>{texts.none}</p>
      ) : (
        <ul className={list}>
          {shown.kinds.map(({ kind, gain, percent, invested, firstDay, lastDay }) => (
            <li key={kind} className="flex items-start justify-between gap-3 px-4 py-3 text-sm">
              <span className="min-w-0 text-rock-600">
                <span className="block font-medium text-rock-900">
                  {kind === "property" ? assets.property : accountTypes[kind]}
                </span>{" "}
                <span className="block">{formatPeriod({ firstDay, lastDay }, messages)}</span>{" "}
                <span className="block">
                  {texts.invested}: <Amount amount={invested} currency={currency} messages={messages} />
                </span>
              </span>
              <Gain result={{ gain, percent, perYear: null }} currency={currency} messages={messages} />
            </li>
          ))}
        </ul>
      )}
      {shown.without.length > 0 && (
        <details className="text-sm text-rock-800">
          <summary className="cursor-pointer py-1">
            {fill(texts.without, { count: String(shown.without.length) })}
          </summary>
          <ul className="list-disc space-y-1 py-1 pl-5 break-words">
            {shown.without.map(({ id, name }) => (
              <li key={id}>{name}</li>
            ))}
          </ul>
          <p>{texts.withoutHint}</p>
        </details>
      )}
    </section>
  );
}
