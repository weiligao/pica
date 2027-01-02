"use client";

import { useState } from "react";
import { flowChart, RADIUS, WIDTH, type Arrow } from "@/lib/flow-chart";
import { fill, formatWhole, type Messages } from "@/lib/i18n";
import { Chips, type Choice } from "./Chips";
import { Explained } from "./Explained";
import { heading, hint, partFill } from "./styles";

/** With more people, amounts are only shown for the person chosen, as they would cover each other. */
const MAX_LABELED = 3;
const short = (name: string) => (name.length > 20 ? `${name.slice(0, 19)}…` : name);
/** People who are combined have a name such as "Anna + Beat". */
const initials = (name: string) =>
  name
    .split(" + ")
    .slice(0, 3)
    .map((each) => [...each][0]?.toUpperCase())
    .join("+");

/** Who gave whom how much: an arrow for each direction between two people. The same amounts are below as text. */
export function FamilyFlowChart({
  people,
  arrows,
  hasShares,
  currency,
  messages: m,
}: {
  /** The viewer first. `color` is the place of each one's color, which stays if others are combined. */
  people: (Choice & { color: number })[];
  arrows: Arrow[];
  /** Whether shares of other payments count too, not only transfers. */
  hasShares: boolean;
  currency: string;
  messages: Messages;
}) {
  const texts = m.familyBalances.chart;
  const [wanted, setWanted] = useState("");
  // Combining people can take one out.
  const chosen = people.length > 2 && people.some(({ id }) => id === wanted) ? wanted : "";
  const chart = flowChart(
    people.map(({ id }) => id),
    arrows,
  );
  const colorOf = (id: string) => partFill(people.find((person) => person.id === id)?.color ?? -1);
  const isAbout = ({ from, to }: Arrow) => chosen === "" || from === chosen || to === chosen;
  const shown = chart.arrows.toSorted((a, b) => Number(isAbout(a)) - Number(isAbout(b)));
  const middle = chart.height / 2;
  return (
    <section aria-labelledby="flow-title" className="space-y-3 rounded-md border border-rock-200 bg-surface p-4">
      <h2 id="flow-title" className={heading}>
        <Explained
          title={fill(hasShares ? texts.titleWithShares : texts.title, { currency })}
          closeLabel={m.common.close}
        >
          <p>{texts.hint}</p>
          {hasShares && <p>{texts.hintShares}</p>}
        </Explained>
      </h2>
      {people.length > 2 && (
        <Chips
          messages={m}
          name="person"
          label={texts.highlight}
          all={texts.everybody}
          choices={people}
          values={[chosen]}
          onChoose={setWanted}
        />
      )}
      <svg
        role="img"
        aria-label={texts.description}
        viewBox={`0 0 ${WIDTH} ${chart.height}`}
        className="mx-auto block w-full max-w-lg"
      >
        {shown.map((arrow) => (
          <polygon
            key={`${arrow.from} ${arrow.to}`}
            points={arrow.points}
            className={`${colorOf(arrow.from)} ${isAbout(arrow) ? "" : "opacity-20"}`}
          />
        ))}
        {shown
          .filter((arrow) => isAbout(arrow) && (chosen !== "" || people.length <= MAX_LABELED))
          .map(({ from, to, amount, label }) => (
            <text
              key={`${from} ${to}`}
              x={label.x}
              y={label.y}
              textAnchor="middle"
              dominantBaseline="central"
              strokeWidth={4}
              paintOrder="stroke"
              className="fill-rock-900 stroke-surface text-[13px] font-medium tabular-nums"
            >
              {formatWhole(amount, m)}
            </text>
          ))}
        {people.map(({ id, name }) => {
          const { x, y } = chart.places.get(id) ?? { x: 0, y: 0 };
          return (
            <g key={id}>
              <circle cx={x} cy={y} r={RADIUS} className={colorOf(id)} />
              <circle cx={x} cy={y} r={RADIUS - 4} className="fill-surface" />
              <text
                x={x}
                y={y}
                textAnchor="middle"
                dominantBaseline="central"
                className={`fill-rock-900 font-semibold ${name.includes(" + ") ? "text-xs" : "text-base"}`}
              >
                {initials(name)}
              </text>
              <text
                x={x}
                y={y < middle - 1 ? y - RADIUS - 14 : y + RADIUS + 14}
                textAnchor="middle"
                dominantBaseline="central"
                strokeWidth={4}
                paintOrder="stroke"
                className={`fill-rock-900 stroke-surface text-sm ${id === chosen ? "font-bold" : "font-medium"}`}
              >
                {short(name)}
              </text>
            </g>
          );
        })}
      </svg>
      {people.length > MAX_LABELED && chosen === "" && <p className={hint}>{texts.choose}</p>}
    </section>
  );
}
