"use client";

import { useState, type ReactNode } from "react";
import type { Messages } from "@/lib/i18n";
import { Chips } from "./Chips";

/** Everybody's assets or regular payments, or one person's. Chosen only in the browser, so that it is in no address and no log. */
export function AssetsByPerson({
  everybody,
  people,
  messages,
}: {
  everybody: ReactNode;
  people: { id: string; name: string; view: ReactNode }[];
  messages: Messages;
}) {
  const [chosen, setChosen] = useState("");
  const person = people.find(({ id }) => id === chosen);
  const { assets } = messages;
  return (
    <div className="space-y-8">
      {people.length > 1 && (
        <Chips
          name="person"
          label={assets.person}
          all={assets.everybody}
          choices={people.map(({ id, name }) => ({ id, name }))}
          values={[person?.id ?? ""]}
          messages={messages}
          onChoose={setChosen}
        />
      )}
      {person?.view ?? everybody}
    </div>
  );
}
