"use client";

import { useState, type ReactNode } from "react";
import type { Messages } from "@/lib/i18n";
import { Chips } from "./Chips";

/** One person's figures of one year. Chosen only in the browser, so that neither is in an address or a log. */
export function TaxesByPerson({
  people,
  years,
  messages,
}: {
  /** The viewer first. */
  people: { id: string; name: string; views: Record<number, ReactNode>; residency: ReactNode }[];
  years: number[];
  messages: Messages;
}) {
  const { taxes: texts } = messages;
  const [firstYear, ...otherYears] = years.map(String);
  const [firstPerson, ...otherPeople] = people;
  const [chosenPerson, setPerson] = useState("");
  const [chosenYear, setYear] = useState("");
  const person = people.find(({ id }) => id === chosenPerson) ?? firstPerson;
  const year = Number(chosenYear || firstYear);
  return (
    <div className="space-y-8">
      <div className="space-y-4">
        {otherPeople.length > 0 && (
          <Chips
            name="person"
            label={texts.person}
            all={firstPerson?.name ?? ""}
            choices={otherPeople.map(({ id, name }) => ({ id, name }))}
            values={[chosenPerson]}
            onChoose={setPerson}
          />
        )}
        <Chips
          name="year"
          label={texts.year}
          all={firstYear ?? ""}
          choices={otherYears.map((id) => ({ id, name: id }))}
          values={[chosenYear]}
          onChoose={setYear}
        />
      </div>
      {person?.views[year]}
      {person?.residency}
    </div>
  );
}
