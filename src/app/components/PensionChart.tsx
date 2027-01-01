"use client";

import { useState } from "react";
import { fill, formatAge, formatAmount, formatFigure, formatWhole, type Messages } from "@/lib/i18n";
import { fromCents, type Cents } from "@/lib/import/amounts";
import { linesOf, shareOf } from "@/lib/months";
import { byAge, type Scenario } from "@/lib/pensions";
import { Chips } from "./Chips";
import { hint, partColor } from "./styles";

const ZERO = BigInt(0);

/** What a document expects at each age to retire, in one of its forecasts. An age's amounts are below once it is chosen. */
export function PensionChart({
  expected,
  currency,
  messages: m,
}: {
  expected: Parameters<typeof byAge>[0];
  currency: string;
  messages: Messages;
}) {
  const { retirement: texts } = m;
  const { of, forecasts } = byAge(expected);
  const [forecast, setForecast] = useState("");
  const [chosen, setChosen] = useState<number | null>(null);
  /** Only while the mouse is on it. */
  const [pointedAt, setPointedAt] = useState<number | null>(null);

  const [first, ...others] = forecasts;
  const ages = (others.find(({ key }) => key === forecast) ?? first)?.ages ?? [];
  const selected =
    ages.find(({ ageMonths }) => ageMonths === chosen) ?? ages.find((age) => age.isRegularAge) ?? ages.at(-1);
  const current = ages.find(({ ageMonths }) => ageMonths === pointedAt) ?? selected;
  if (!first || !selected || !current) {
    return null;
  }
  // The same scale for all forecasts, so that they can be compared.
  const lines = linesOf(forecasts.flatMap((each) => each.ages.map(({ amount }) => ({ in: amount, out: ZERO }))));
  const top = lines[0] ?? ZERO;
  const nameOf = ({ scenario, rate }: { scenario: Scenario; rate: string | null }) =>
    [
      scenario === "expected" ? texts.chart.onlyForecast : texts.scenarios[scenario],
      ...(rate === null ? [] : [fill(m.assets.share, { share: formatFigure(rate, m) })]),
    ].join(", ");
  const money = (cents: Cents) => `${currency} ${formatAmount(fromCents(cents), m)}`;
  const amountText = (cents: Cents) =>
    fill(of === "pension" ? texts.perMonth : texts.capital, { amount: money(cents) });
  const { difference } = current;

  return (
    <section aria-labelledby="pensions-title" className="space-y-3 rounded-md border border-rock-200 bg-surface p-4">
      <h3 id="pensions-title" className="text-sm font-medium text-rock-900">
        {texts.chart[of]}
      </h3>
      {others.length > 0 && (
        <Chips
          messages={m}
          name="forecast"
          label={texts.chart.forecast}
          all={nameOf(first)}
          choices={others.map((each) => ({ id: each.key, name: nameOf(each) }))}
          values={[forecast]}
          onChoose={setForecast}
        />
      )}
      <div className="flex gap-2 text-xs text-rock-600 tabular-nums">
        <div aria-hidden="true" className="pt-2 text-right">
          <div className="relative h-48">
            {lines.map((line) => (
              <div key={String(line)}>
                {/* Takes up the width, as the label itself is placed freely. */}
                <span className="invisible block h-0">{formatWhole(fromCents(line), m)}</span>
                <span className="absolute right-0 -translate-y-1/2" style={{ top: `${shareOf(top - line, top)}%` }}>
                  {formatWhole(fromCents(line), m)}
                </span>
              </div>
            ))}
          </div>
        </div>
        <div className="min-w-0 flex-1 overflow-x-auto pt-2">
          <fieldset className="relative w-max min-w-full">
            <legend className="sr-only">{texts.chart.age}</legend>
            <div aria-hidden="true" className="absolute inset-x-0 top-0 h-48">
              {lines.map((line) => (
                <span
                  key={String(line)}
                  className={`absolute inset-x-0 border-t ${line === ZERO ? "border-rock-400" : "border-rock-200"}`}
                  style={{ top: `${shareOf(top - line, top)}%` }}
                />
              ))}
            </div>
            <div className="flex">
              {ages.map(({ ageMonths, isRegularAge, amount }) => (
                <label
                  key={ageMonths}
                  className="relative min-w-7 flex-1 cursor-pointer rounded-sm has-checked:bg-rock-900/8 hover:bg-rock-900/5 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-glacier-600"
                  onPointerEnter={(event) => event.pointerType === "mouse" && setPointedAt(ageMonths)}
                  onPointerLeave={() => setPointedAt(null)}
                >
                  <input
                    type="radio"
                    name="age"
                    checked={ageMonths === selected.ageMonths}
                    onChange={() => {
                      setChosen(ageMonths);
                      // The mouse can rest on another one while somebody uses the keyboard.
                      setPointedAt(null);
                    }}
                    className="sr-only"
                  />
                  <span className="sr-only">
                    {formatAge(ageMonths, m)}
                    {isRegularAge && "*"}: {amountText(amount)}
                  </span>
                  <span aria-hidden="true" className="relative block h-48">
                    <span
                      className={`absolute inset-x-[15%] bottom-0 mx-auto max-w-6 rounded-t ${partColor(0)}`}
                      style={{ height: `${shareOf(amount, top)}%` }}
                    />
                  </span>
                  <span
                    aria-hidden="true"
                    className={`block pt-1 text-center ${isRegularAge ? "font-semibold text-rock-900" : ""}`}
                  >
                    {Math.floor(ageMonths / 12)}
                    {isRegularAge && "*"}
                    {ageMonths % 12 > 0 && (
                      <span className="block px-1">
                        {fill(texts.chart.moreMonths, { months: String(ageMonths % 12) })}
                      </span>
                    )}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </div>
      <div className="space-y-1 text-sm text-rock-800">
        <p>
          {formatAge(current.ageMonths, m)}:{" "}
          <span className="font-medium text-rock-900 tabular-nums">{amountText(current.amount)}</span>
        </p>
        {difference !== null && difference !== ZERO && (
          <p>
            {fill(difference < ZERO ? texts.chart.less : texts.chart.more, {
              amount: money(difference < ZERO ? -difference : difference),
            })}
          </p>
        )}
        {of === "pension" && current.capital !== null && (
          <p>{fill(texts.chart.instead, { amount: `${currency} ${formatAmount(current.capital, m)}` })}</p>
        )}
      </div>
      {ages.some((age) => age.isRegularAge) && <p className={hint}>{texts.chart.star}</p>}
    </section>
  );
}
