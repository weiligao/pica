"use client";

import { useEffect, useRef, useState } from "react";
import { balancesOf, linked } from "@/lib/balances";
import { formatAmount, formatDay, formatWhole, type Messages } from "@/lib/i18n";
import { fromCents, type Cents } from "@/lib/import/amounts";
import { linesOf, shareOf } from "@/lib/months";
import { Explained } from "./Explained";
import { heading } from "./styles";

const ZERO = BigInt(0);
/** So that each point can be tapped. */
const POINT_WIDTH_REM = 1.75;

/** An account's balance, or what it was worth, at the end of each statement. One of them is below the chart once it is chosen. */
export function BalanceChart({
  title,
  statements,
  gaps,
  currency,
  messages: m,
}: {
  title: string;
  statements: { id: string; lastDay: string; closing: string }[];
  /** Days without a statement. */
  gaps: { firstDay: string }[];
  currency: string;
  messages: Messages;
}) {
  const texts = m.accounts;
  const [chosen, setChosen] = useState<string | null>(null);
  /** Only while the mouse is on it. */
  const [pointedAt, setPointedAt] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The latest first, if there are too many for the screen.
    scroller.current?.scrollTo({ left: scroller.current.scrollWidth });
  }, []);

  const { points, years } = balancesOf(statements, gaps);
  const selected = points.find(({ id }) => id === chosen) ?? points.at(-1);
  const current = points.find(({ id }) => id === pointedAt) ?? selected;
  if (!selected || !current || points.length < 2) {
    return null;
  }
  const lines = linesOf(
    points.map(({ balance }) => ({ in: balance > ZERO ? balance : ZERO, out: balance < ZERO ? balance : ZERO })),
  );
  const [top, bottom] = [lines[0] ?? ZERO, lines.at(-1) ?? ZERO];
  const heightOf = (balance: Cents) => shareOf(top - balance, top - bottom);
  const zero = heightOf(ZERO);
  const runs = linked(points);

  return (
    <section aria-label={title} className="space-y-3 rounded-md border border-rock-200 bg-surface p-4">
      <h2 className={heading}>
        {runs.length > 1 ? (
          <Explained title={title} closeLabel={m.common.close}>
            <p>{texts.balancesGap}</p>
          </Explained>
        ) : (
          title
        )}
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
        <div ref={scroller} className="min-w-0 flex-1 overflow-x-auto pt-2">
          <fieldset
            className="relative min-w-full px-3 pb-6"
            style={{ width: `${points.length * POINT_WIDTH_REM}rem` }}
          >
            <legend className="sr-only">{texts.balancesDay}</legend>
            <div className="relative h-48">
              <div aria-hidden="true">
                {lines.map((line) => (
                  <span
                    key={String(line)}
                    className={`absolute -inset-x-3 border-t ${line === ZERO ? "border-rock-400" : "border-rock-200"}`}
                    style={{ top: `${heightOf(line)}%` }}
                  />
                ))}
                {years.map(({ year, place }) => (
                  <span
                    key={year}
                    className="absolute inset-y-0 border-l border-rock-200"
                    style={{ left: `${place}%` }}
                  >
                    <span className="absolute top-full left-0 -translate-x-1/2 pt-1">{year}</span>
                  </span>
                ))}
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 size-full text-part-1"
                >
                  {runs.map((run) => {
                    const path = run.map(({ place, balance }) => `${place},${heightOf(balance)}`);
                    return (
                      <g key={run[0]?.id}>
                        <polygon
                          points={[`${run[0]?.place ?? 0},${zero}`, ...path, `${run.at(-1)?.place ?? 0},${zero}`].join(
                            " ",
                          )}
                          fill="currentColor"
                          opacity="0.1"
                        />
                        <polyline
                          points={path.join(" ")}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinejoin="round"
                          vectorEffect="non-scaling-stroke"
                        />
                      </g>
                    );
                  })}
                </svg>
                <span className="absolute inset-y-0 border-l border-rock-500" style={{ left: `${current.place}%` }} />
                {points.map(({ id, place, balance }) => (
                  <span
                    key={id}
                    className={`absolute -translate-1/2 rounded-full border-2 border-surface bg-part-1 ${id === current.id ? "size-4" : "size-3"}`}
                    style={{ left: `${place}%`, top: `${heightOf(balance)}%` }}
                  />
                ))}
              </div>
              {points.map(({ id, day, balance, place }, i) => {
                // Each point can be chosen halfway to the next on either side.
                const from = i === 0 ? place : (place + (points[i - 1]?.place ?? place)) / 2;
                const to = (place + (points[i + 1]?.place ?? place)) / 2;
                return (
                  <label
                    key={id}
                    className="absolute inset-y-0 cursor-pointer rounded-sm has-focus-visible:outline-2 has-focus-visible:outline-glacier-600"
                    style={{
                      left: i === 0 ? "-0.75rem" : `${from}%`,
                      right: i === points.length - 1 ? "-0.75rem" : `${100 - to}%`,
                    }}
                    onPointerEnter={(event) => event.pointerType === "mouse" && setPointedAt(id)}
                    onPointerLeave={() => setPointedAt(null)}
                  >
                    <input
                      type="radio"
                      name="balance"
                      checked={id === selected.id}
                      onChange={() => setChosen(id)}
                      className="sr-only"
                    />
                    <span className="sr-only">
                      {formatDay(day, m)}: {currency} {formatAmount(fromCents(balance), m)}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        </div>
      </div>
      <p className="text-sm text-rock-800">
        {formatDay(current.day, m)}:{" "}
        <span className="font-medium whitespace-nowrap text-rock-900 tabular-nums">
          {currency} {formatAmount(fromCents(current.balance), m)}
        </span>
      </p>
    </section>
  );
}
