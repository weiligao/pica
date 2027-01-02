"use client";

import { useState, type FormEvent } from "react";
import { fill, formatDay, formatMonth, type Messages } from "@/lib/i18n";
import { rentsOn, type Tenancy } from "@/lib/tenancies";
import { Amount } from "./Amount";
import { Confirm } from "./Confirm";
import { Notice } from "./Notice";
import { RemoveButton } from "./RemoveButton";
import { parseRents, RentFields, type RentedProperty, type TypedRents } from "./RentFields";
import { field, fieldLabel, hint, list, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

/** What a tenancy pays from which day on, newest first, and a form for a new rent. */
export function RentsForm({
  tenancy,
  properties,
  currency,
  today,
  messages: m,
}: {
  tenancy: Tenancy;
  /** All it can have. */
  properties: RentedProperty[];
  currency: string;
  today: string;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const { id, rents, firstDay: start } = tenancy;
  const isRented = (property: RentedProperty) => rents.some(({ propertyId }) => propertyId === property.id);
  const rented = properties.filter(isRented);
  const latest = rentsOn(
    tenancy,
    "9999-12-31",
    rented.map((each) => each.id),
  );
  const [typed, setTyped] = useState<TypedRents>(
    Object.fromEntries(
      latest.map(({ propertyId, net, additionalCosts, indexMonth }) => [
        propertyId,
        // A new rent is based on a newer month, so the last one isn't suggested.
        { net, additionalCosts: additionalCosts ?? "", indexMonth: indexMonth && "" },
      ]),
    ),
  );
  const [firstDay, setFirstDay] = useState(today);
  const texts = m.tenancies;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      const chosen = parseRents(typed);
      if (!chosen) {
        return { text: texts.wrongRent, isError: true };
      }
      if (firstDay < start || (tenancy.lastDay !== null && firstDay > tenancy.lastDay)) {
        return { text: texts.outside, isError: true };
      }
      await send("POST", `/api/tenancies/${id}/rents`, { firstDay, rents: chosen });
      return { text: m.properties.saved };
    });
  };
  const remove = (day: string) => {
    act(async () => {
      await send("DELETE", `/api/tenancies/${id}/rents`, { firstDay: day });
      return { text: texts.removed };
    });
  };
  const named = (propertyId: string) => properties.find((each) => each.id === propertyId)?.name ?? "";

  return (
    <>
      <ul className={list}>
        {[...Map.groupBy(rents, (rent) => rent.firstDay)].map(([day, ofDay]) => (
          <li key={day} className="flex items-start justify-between gap-3 px-4 py-2 text-sm text-rock-800">
            <div className="min-w-0 flex-1 py-1">
              <p className="font-medium text-rock-900">{fill(texts.from, { day: formatDay(day, m) })}</p>
              <ul>
                {ofDay.map(({ propertyId, net, additionalCosts, indexMonth }) => (
                  <li key={propertyId} className="break-words text-rock-600">
                    {named(propertyId)}: {texts.net} <Amount amount={net} currency={currency} messages={m} />
                    {additionalCosts !== null && (
                      <>
                        , {texts.costs} <Amount amount={additionalCosts} currency={currency} messages={m} />
                      </>
                    )}
                    {indexMonth !== null && `, ${fill(texts.basedOn, { month: formatMonth(indexMonth, m) })}`}
                  </li>
                ))}
              </ul>
            </div>
            {day !== start && (
              <Confirm
                question={{
                  ...texts.confirmRemoveRent,
                  title: fill(texts.confirmRemoveRent.title, { day: formatDay(day, m) }),
                }}
                cancelLabel={m.common.cancel}
                onConfirm={() => remove(day)}
                trigger={(ask) => (
                  <RemoveButton
                    label={fill(texts.removeRent, { day: formatDay(day, m) })}
                    disabled={isBusy}
                    onClick={ask}
                  />
                )}
              />
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="space-y-4">
        <p className={hint}>{texts.rentsHint}</p>
        <label className={fieldLabel}>
          <span className="block">{texts.newRent}</span>
          <input
            type="date"
            className={field}
            value={firstDay}
            min={start}
            max={tenancy.lastDay ?? undefined}
            onChange={(event) => setFirstDay(event.target.value)}
            required
          />
        </label>
        <RentFields
          rented={rented}
          others={properties.filter((each) => !isRented(each))}
          currency={currency}
          value={typed}
          onChange={setTyped}
          messages={m}
        />
        <button type="submit" className={secondaryButton} disabled={isBusy}>
          {texts.saveRent}
        </button>
      </form>
      <Notice {...outcome} />
    </>
  );
}
