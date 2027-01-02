"use client";

import { useState } from "react";
import { fill, formatWhole, type Messages } from "@/lib/i18n";
import { fromCents, toCents, type Cents } from "@/lib/import/amounts";
import { linesOf, shareOf } from "@/lib/months";
import { Explained } from "./Explained";
import { heading, textLink } from "./styles";

const ZERO = BigInt(0);

/** The savings at each age as a line, in a band from the cautious to the optimistic calculation. */
export function ForecastChart({
  years,
  retirementAge,
  currency,
  messages: m,
}: {
  years: { age: number; low: string; medium: string; high: string }[];
  retirementAge: number;
  currency: string;
  messages: Messages;
}) {
  const texts = m.forecast.chart;
  const [first, last] = [years[0], years.at(-1)];
  const [chosen, setChosen] = useState(Math.max(retirementAge, first?.age ?? 0));
  /** Only while the mouse is on it. */
  const [pointedAt, setPointedAt] = useState<number | null>(null);
  const current = years.find(({ age }) => age === (pointedAt ?? chosen)) ?? first;
  if (!first || !last || !current || years.length < 2) {
    return null;
  }
  const all = years.flatMap(({ low, medium, high }) => [low, medium, high].map(toCents));
  const lines = linesOf(all.map((each) => ({ in: each > ZERO ? each : ZERO, out: each < ZERO ? each : ZERO })));
  const [top, bottom] = [lines[0] ?? ZERO, lines.at(-1) ?? ZERO];
  const heightOf = (amount: Cents) => shareOf(top - amount, top - bottom);
  const placeOf = (age: number) => ((age - first.age) / (last.age - first.age)) * 100;
  const pathOf = (key: "low" | "medium" | "high") =>
    years.map((year) => `${placeOf(year.age)},${heightOf(toCents(year[key]))}`);
  const money = (amount: string) => `${currency} ${formatWhole(amount, m)}`;
  const labeled = years.filter(({ age }) => age % 10 === 0);
  const half = 50 / (years.length - 1);
  return (
    <section aria-labelledby="savings-title" className="space-y-3 rounded-md border border-rock-200 bg-surface p-4">
      <h2 className={heading}>
        <Explained title={texts.title} titleId="savings-title" closeLabel={m.common.close}>
          <p>{texts.hint}</p>
        </Explained>
      </h2>
      <div className="flex gap-2 text-xs text-rock-600 tabular-nums">
        <div aria-hidden="true" className="pt-2 text-right">
          <div className="relative h-48">
            {lines.map((line) => (
              <div key={String(line)}>
                {/* Takes up the width, as the label itself is placed freely. */}
                <span className="invisible block h-0">{formatWhole(fromCents(line), m)}</span>
                <span className="absolute right-0 -translate-y-1/2" style={{ top: `${heightOf(line)}%` }}>
                  {formatWhole(fromCents(line), m)}
                </span>
              </div>
            ))}
          </div>
        </div>
        <fieldset className="relative min-w-0 flex-1 px-3 pt-2 pb-6">
          <legend className="sr-only">{texts.age}</legend>
          <div className="relative h-48">
            <div aria-hidden="true">
              {lines.map((line) => (
                <span
                  key={String(line)}
                  className={`absolute -inset-x-3 border-t ${line === ZERO ? "border-rock-400" : "border-rock-200"}`}
                  style={{ top: `${heightOf(line)}%` }}
                />
              ))}
              {labeled.map(({ age }) => (
                <span
                  key={age}
                  className="absolute inset-y-0 border-l border-rock-200"
                  style={{ left: `${placeOf(age)}%` }}
                >
                  <span className="absolute top-full left-0 -translate-x-1/2 pt-1">{age}</span>
                </span>
              ))}
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full text-part-1">
                <polygon
                  points={[...pathOf("high"), ...pathOf("low").reverse()].join(" ")}
                  fill="currentColor"
                  opacity="0.2"
                />
                <polyline
                  points={pathOf("medium").join(" ")}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
              {retirementAge > first.age && (
                <span
                  className="absolute inset-y-0 border-l border-dashed border-rock-500"
                  style={{ left: `${placeOf(retirementAge)}%` }}
                />
              )}
              <span
                className="absolute inset-y-0 border-l border-rock-500"
                style={{ left: `${placeOf(current.age)}%` }}
              />
              <span
                className="absolute size-3 -translate-1/2 rounded-full border-2 border-surface bg-part-1"
                style={{ left: `${placeOf(current.age)}%`, top: `${heightOf(toCents(current.medium))}%` }}
              />
            </div>
            {years.map(({ age, low, medium, high }) => (
              <label
                key={age}
                className="absolute inset-y-0 cursor-pointer rounded-sm has-focus-visible:outline-2 has-focus-visible:outline-glacier-600"
                style={{ left: `${placeOf(age) - half}%`, width: `${2 * half}%` }}
                onPointerEnter={(event) => event.pointerType === "mouse" && setPointedAt(age)}
                onPointerLeave={() => setPointedAt(null)}
              >
                <input
                  type="radio"
                  name="forecast-age"
                  checked={age === chosen}
                  onChange={() => {
                    setChosen(age);
                    // The mouse can rest on another one while somebody uses the keyboard.
                    setPointedAt(null);
                  }}
                  className="sr-only"
                />
                <span className="sr-only">
                  {fill(texts.atAge, { age: String(age) })}: {money(medium)}. {texts.low}: {money(low)}. {texts.high}:{" "}
                  {money(high)}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-rock-600">
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="w-6 border-t-2 border-part-1" />
          {texts.medium}
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="h-3 w-6 shrink-0 bg-part-1 opacity-20" />
          {texts.band}
        </li>
        {retirementAge > first.age && (
          <li className="flex items-center gap-2">
            <span aria-hidden="true" className="h-4 border-l border-dashed border-rock-500" />
            {texts.retirement}
          </li>
        )}
      </ul>
      <p className="text-sm text-rock-800">
        {fill(texts.atAge, { age: String(current.age) })}:{" "}
        <span className="font-medium whitespace-nowrap text-rock-900 tabular-nums">{money(current.medium)}</span>
        <span className="block text-rock-600 tabular-nums">
          {texts.low} {money(current.low)}, {texts.high.toLowerCase()} {money(current.high)}
        </span>
      </p>
      <details>
        <summary className={`${textLink} cursor-pointer`}>{texts.table}</summary>
        <table className="mt-3 w-full text-right text-sm text-rock-900 tabular-nums">
          <thead className="text-rock-600">
            <tr>
              <th scope="col" className="py-1 text-left font-medium">
                {texts.age}
              </th>
              {[texts.low, m.retirement.scenarios.medium, texts.high].map((name) => (
                <th key={name} scope="col" className="py-1 pl-2 font-medium">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {years.map(({ age, low, medium, high }) => (
              <tr key={age} className="border-t border-rock-200">
                <th scope="row" className="py-1 text-left font-normal">
                  {age}
                </th>
                {[low, medium, high].map((amount, i) => (
                  <td key={["low", "medium", "high"][i]} className="py-1 pl-2">
                    {formatWhole(amount, m)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
