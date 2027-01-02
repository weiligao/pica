"use client";

import { useEffect, useRef, useState } from "react";
import { CATEGORIES } from "@/lib/categories";
import { fill, formatAmount, formatMonth, formatMonthLetter, formatWhole, type Messages } from "@/lib/i18n";
import { fromCents, type Cents } from "@/lib/import/amounts";
import {
  columnOf,
  linesOf,
  OTHER_PARTS,
  partsOf,
  shareOf,
  type Column,
  type Month,
  type MonthlySum,
  type Part,
  type Split,
} from "@/lib/months";
import type { PaymentSums } from "@/lib/payments";
import { Amount } from "./Amount";
import { Chips, type Choice } from "./Chips";
import { Explained } from "./Explained";
import { heading, hint, partColor, textLink } from "./styles";

const NOTHING = BigInt(0);

/** One month's money in, upward, or out, downward: each part as long as its amount. */
function Bar({
  flow,
  column,
  parts,
  highlighted,
  height,
}: {
  flow: "in" | "out";
  column: Column;
  parts: Part[];
  /** The ID of a part. The others fade. */
  highlighted: string | null;
  height: number;
}) {
  return (
    <span
      className={`absolute inset-x-[15%] mx-auto flex max-w-6 gap-px overflow-hidden ${flow === "in" ? "bottom-0 flex-col-reverse rounded-t" : "top-0 flex-col rounded-b"}`}
      style={{ height: `${height}%` }}
    >
      {parts.map((part, i) => {
        const cents = column.parts[i]?.[flow] ?? NOTHING;
        return (
          cents !== NOTHING && (
            <span
              key={part.id}
              className={`min-h-px basis-0 ${partColor(part.color)} ${highlighted !== null && highlighted !== part.id ? "opacity-20" : ""}`}
              style={{ flexGrow: shareOf(cents, column[flow]) }}
            />
          )
        );
      })}
    </span>
  );
}

const swatch = "mr-2 inline-block size-3 rounded-sm";

/** Money in and out, a row each. */
function FlowTable({
  caption,
  rows,
  isColored = false,
  difference,
  highlighted = null,
  onHighlight,
  messages: m,
}: {
  caption: string;
  rows: { key: string; name: string; color?: string; flows: Pick<Column, "in" | "out"> }[];
  /** Whether the chart has a color for each direction. */
  isColored?: boolean;
  difference?: Cents;
  /** The key of a row. */
  highlighted?: string | null;
  /** For rows with a color. */
  onHighlight?: (key: string | null) => void;
  messages: Messages;
}) {
  const number = "py-1.5 pl-3 text-right align-top";
  const amount = (cents: Cents) => <Amount amount={fromCents(cents)} messages={m} />;
  return (
    <table className="w-full text-sm text-rock-800">
      <caption className="pb-1 text-left font-medium text-rock-900">{caption}</caption>
      <thead className="text-rock-600">
        <tr>
          <td />
          <th scope="col" className={`${number} font-normal`}>
            {isColored && <span aria-hidden="true" className={`${swatch} ${partColor(0)}`} />}
            {m.payments.moneyIn}
          </th>
          <th scope="col" className={`${number} font-normal`}>
            {isColored && <span aria-hidden="true" className={`${swatch} ${partColor(1)}`} />}
            {m.payments.moneyOut}
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-rock-200 border-t border-rock-200">
        {rows.map(({ key, name, color, flows }) => (
          <tr key={key}>
            <th scope="row" className="text-left font-normal break-words">
              {color && onHighlight ? (
                <button
                  type="button"
                  aria-pressed={key === highlighted}
                  className="w-full cursor-pointer rounded-sm py-1.5 text-left hover:bg-rock-100 aria-pressed:font-semibold aria-pressed:text-rock-900"
                  onClick={() => onHighlight(key === highlighted ? null : key)}
                >
                  <span aria-hidden="true" className={`${swatch} ${color}`} />
                  {name}
                </button>
              ) : (
                <span className="block py-1.5">{name}</span>
              )}
            </th>
            <td className={number}>{amount(flows.in)}</td>
            <td className={number}>{amount(flows.out)}</td>
          </tr>
        ))}
        {difference !== undefined && (
          <tr className="font-medium text-rock-900">
            <th scope="row" className="py-1.5 text-left font-medium">
              {m.payments.difference}
            </th>
            <td colSpan={2} className={number}>
              {amount(difference)}
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

/** Money in and out per month, of all payments found. A month's amounts are below the chart once it is chosen. */
export function PaymentChart({
  sums: { currency, months, monthly },
  all,
  accounts,
  holders,
  messages: m,
}: {
  sums: PaymentSums;
  /** Without any filter: parts keep their color, whatever is filtered. */
  all: MonthlySum[];
  accounts: Choice[];
  holders: Choice[];
  messages: Messages;
}) {
  const texts = m.payments.chart;
  const [split, setSplit] = useState<Split | null>(null);
  const [wanted, setWanted] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  /** Only while the mouse is on it. */
  const [pointedAt, setPointedAt] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The latest months first, if there are too many for the screen.
    scroller.current?.scrollTo({ left: scroller.current.scrollWidth });
  }, [months]);

  const selected = months.find(({ month }) => month === chosen) ?? months.at(-1);
  const current = months.find(({ month }) => month === pointedAt) ?? selected;
  if (!monthly || !selected || !current || months.length < 2) {
    return null;
  }
  const parts = partsOf(monthly, all, split);
  // A filter can leave it out.
  const highlighted = parts.some(({ id }) => id === wanted) ? wanted : null;
  const columns = months.map((each) => ({ ...each, ...columnOf(monthly, each.month, parts, split) }));
  const lines = linesOf(columns);
  const [top, bottom] = [lines[0] ?? NOTHING, lines.at(-1) ?? NOTHING];
  const zero = shareOf(top, top - bottom);
  const nameOf = (id: string) => {
    if (id === OTHER_PARTS) {
      return texts.otherParts;
    }
    switch (split) {
      case "category": {
        const category = CATEGORIES.find((each) => each === id);
        return category ? m.categories[category] : m.categoryForm.open;
      }
      case "holder":
        return holders.find((each) => each.id === id)?.name ?? id;
      case "account":
        return accounts.find((each) => each.id === id)?.name ?? id;
      case null:
        return id;
    }
  };
  const splits: { id: Split; name: string }[] = [
    { id: "category", name: m.payments.category },
    ...(holders.length > 1 ? [{ id: "holder" as const, name: m.payments.holder }] : []),
    ...(accounts.length > 1 ? [{ id: "account" as const, name: m.payments.account }] : []),
  ];
  const spoken = (cents: Cents) => `${currency} ${formatAmount(fromCents(cents), m)}`;
  const now = columnOf(monthly, current.month, parts, split);
  /** Its year would cover the first one's. */
  const hasJanuarySoon = months.slice(1, 3).some(({ month }) => month.endsWith("-01"));
  const hasGap = ({ missing, noted }: Month) => missing.length + noted.length > 0;
  const named = (ids: string[]) => ids.map((id) => accounts.find((each) => each.id === id)?.name ?? id).join(", ");

  return (
    <section aria-label={texts.title} className="space-y-3 rounded-md border border-rock-200 bg-surface p-4">
      <h2 className={heading}>
        {split === null ? (
          texts.title
        ) : (
          <Explained title={texts.title} closeLabel={m.common.close}>
            <p>{texts.highlight}</p>
          </Explained>
        )}
      </h2>
      <Chips
        name="split"
        label={texts.split}
        all={texts.noSplit}
        choices={splits}
        values={[split ?? ""]}
        onChoose={(id) => {
          setSplit(splits.find((each) => each.id === id)?.id ?? null);
          setWanted(null);
        }}
      />
      <div className="flex gap-2 text-xs text-rock-600 tabular-nums">
        <div aria-hidden="true" className="pt-2 text-right">
          <div className="relative h-56">
            {lines.map((line) => (
              <div key={String(line)}>
                {/* Takes up the width, as the label itself is placed freely. */}
                <span className="invisible block h-0">{formatWhole(fromCents(line), m)}</span>
                <span
                  className="absolute right-0 -translate-y-1/2"
                  style={{ top: `${shareOf(top - line, top - bottom)}%` }}
                >
                  {formatWhole(fromCents(line), m)}
                </span>
              </div>
            ))}
          </div>
        </div>
        <div ref={scroller} className="min-w-0 flex-1 overflow-x-auto pt-2">
          <fieldset className="relative w-max min-w-full pr-2">
            <legend className="sr-only">{texts.month}</legend>
            <div aria-hidden="true" className="absolute inset-x-0 top-0 h-56">
              {lines.map((line) => (
                <span
                  key={String(line)}
                  className={`absolute inset-x-0 border-t ${line === NOTHING ? "border-rock-400" : "border-rock-200"}`}
                  style={{ top: `${shareOf(top - line, top - bottom)}%` }}
                />
              ))}
            </div>
            <div className="flex">
              {columns.map((column, i) => (
                <label
                  key={column.month}
                  className="relative min-w-6 flex-1 cursor-pointer rounded-sm has-checked:bg-rock-900/8 hover:bg-rock-900/5 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-glacier-600"
                  onPointerEnter={(event) => event.pointerType === "mouse" && setPointedAt(column.month)}
                  onPointerLeave={() => setPointedAt(null)}
                >
                  <input
                    type="radio"
                    name="month"
                    checked={column.month === selected.month}
                    onChange={() => setChosen(column.month)}
                    className="sr-only"
                  />
                  <span className="sr-only">
                    {fill(texts.amounts, {
                      month: formatMonth(column.month, m),
                      in: spoken(column.in),
                      out: spoken(column.out),
                    })}
                  </span>
                  <span aria-hidden="true" className="block h-56">
                    <span className="relative block" style={{ height: `${zero}%` }}>
                      <Bar
                        flow="in"
                        column={column}
                        parts={parts}
                        highlighted={highlighted}
                        height={shareOf(column.in, top)}
                      />
                    </span>
                    <span className="relative block" style={{ height: `${100 - zero}%` }}>
                      <Bar
                        flow="out"
                        column={column}
                        parts={parts}
                        highlighted={highlighted}
                        height={shareOf(column.out, bottom)}
                      />
                    </span>
                  </span>
                  <span aria-hidden="true" className="block h-9 pt-1 text-center">
                    {formatMonthLetter(column.month, m)}
                    {hasGap(column) && "*"}
                    {(column.month.endsWith("-01") || (i === 0 && !hasJanuarySoon)) && (
                      <span className="absolute bottom-0 left-0">{column.month.slice(0, 4)}</span>
                    )}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </div>
      {months.some(hasGap) && <p className={hint}>{texts.star}</p>}
      <FlowTable
        caption={`${formatMonth(current.month, m)}, ${currency}`}
        rows={[
          ...(split === null
            ? []
            : parts.map((part, i) => ({
                key: part.id,
                name: nameOf(part.id),
                color: partColor(part.color),
                flows: now.parts[i] ?? { in: NOTHING, out: NOTHING },
              }))),
          { key: "all", name: texts.together, flows: now },
        ]}
        isColored={split === null}
        difference={now.in + now.out}
        highlighted={highlighted}
        onHighlight={setWanted}
        messages={m}
      />
      {current.missing.length > 0 && (
        <p className={`${hint} break-words`}>{fill(texts.missing, { accounts: named(current.missing) })}</p>
      )}
      {current.noted.length > 0 && (
        <p className={`${hint} break-words`}>{fill(texts.noted, { accounts: named(current.noted) })}</p>
      )}
      <details>
        <summary className={`${textLink} cursor-pointer`}>{texts.table}</summary>
        <div className="pt-3">
          <FlowTable
            caption={`${texts.title}, ${currency}`}
            rows={columns
              .map((column) => ({
                key: column.month,
                name: `${formatMonth(column.month, m)}${hasGap(column) ? " *" : ""}`,
                flows: column,
              }))
              .reverse()}
            messages={m}
          />
        </div>
      </details>
    </section>
  );
}
