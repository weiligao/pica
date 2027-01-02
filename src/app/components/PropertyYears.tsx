"use client";

import { useState, type FormEvent } from "react";
import { fill, type Messages } from "@/lib/i18n";
import { FIRST_YEAR, parseAmount, type PropertyCountry, type YearFigures } from "@/lib/properties";
import { Amount } from "./Amount";
import { Confirm } from "./Confirm";
import { Disclosure } from "./Disclosure";
import { Explained } from "./Explained";
import { Notice } from "./Notice";
import { RemoveButton } from "./RemoveButton";
import { field, fieldLabel, heading, list, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

const FIGURES = ["additionalCosts", "fundPaid", "fundBalance", "taxValue", "rentalValue"] as const;
/** Only Switzerland taxes these. */
const SWISS: readonly string[] = ["taxValue", "rentalValue"];

/** What is there already, so that saving one more figure keeps the others. */
const typedOf = (years: YearFigures[], year: string) => {
  const known = years.find((each) => String(each.year) === year);
  return Object.fromEntries(FIGURES.map((key) => [key, known?.[key] ?? ""])) as Record<
    (typeof FIGURES)[number],
    string
  >;
};

/** What the manager's yearly statements and the tax office say about a property, newest first, and a form for a year. */
export function PropertyYears({
  id,
  country,
  currency,
  years,
  today,
  messages: m,
}: {
  id: string;
  country: PropertyCountry;
  currency: string;
  years: YearFigures[];
  today: string;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const thisYear = Number(today.slice(0, 4));
  // The statement comes after the year.
  const [year, setYear] = useState(String(thisYear - 1));
  const [typed, setTyped] = useState(() => typedOf(years, year));
  const texts = m.propertyYears;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      const figures = FIGURES.map((key) => [key, typed[key].trim() === "" ? null : parseAmount(typed[key])] as const);
      if (figures.some(([key, amount]) => amount === null && typed[key].trim() !== "")) {
        return { text: texts.wrong, isError: true };
      }
      if (figures.every(([, amount]) => amount === null)) {
        return { text: texts.nothing, isError: true };
      }
      await send("POST", `/api/properties/${id}/years`, { year: Number(year), ...Object.fromEntries(figures) });
      return { text: m.properties.saved };
    });
  };
  const remove = (which: number) => {
    act(async () => {
      await send("DELETE", `/api/properties/${id}/years`, { year: which });
      if (String(which) === year) {
        setTyped(typedOf([], year));
      }
      return { text: texts.removed };
    });
  };

  return (
    <section className="space-y-3">
      <h3 className={heading}>
        <Explained title={texts.title} closeLabel={m.common.close}>
          <p>{texts.hint}</p>
          <p>{texts.hintFund}</p>
          {country === "CH" && <p>{texts.hintTax}</p>}
        </Explained>
      </h3>
      {years.length > 0 && (
        <ul className={list}>
          {years.map((each) => (
            <li key={each.year} className="flex items-start justify-between gap-3 px-4 py-2 text-sm text-rock-800">
              <div className="min-w-0 flex-1 py-1">
                <p className="font-medium text-rock-900">{each.year}</p>
                <dl>
                  {FIGURES.map((key) => {
                    const amount = each[key];
                    return (
                      amount !== null && (
                        <div key={key} className="flex flex-wrap justify-between gap-x-3">
                          <dt className="text-rock-600">{texts[key]}</dt>
                          <dd className="ml-auto">
                            <Amount amount={amount} currency={currency} messages={m} />
                          </dd>
                        </div>
                      )
                    );
                  })}
                </dl>
              </div>
              <Confirm
                question={{
                  ...texts.confirmRemove,
                  title: fill(texts.confirmRemove.title, { year: String(each.year) }),
                }}
                cancelLabel={m.common.cancel}
                onConfirm={() => remove(each.year)}
                trigger={(ask) => (
                  <RemoveButton
                    label={fill(texts.remove, { year: String(each.year) })}
                    disabled={isBusy}
                    onClick={ask}
                  />
                )}
              />
            </li>
          ))}
        </ul>
      )}
      <Disclosure title={texts.add}>
        <form onSubmit={submit} className="space-y-4">
          <label className={fieldLabel}>
            <span className="block">{texts.year}</span>
            <input
              type="number"
              className={field}
              value={year}
              min={FIRST_YEAR}
              max={thisYear}
              onChange={(event) => {
                setYear(event.target.value);
                setTyped(typedOf(years, event.target.value));
              }}
              required
            />
          </label>
          {FIGURES.filter((key) => country === "CH" || !SWISS.includes(key)).map((key) => (
            <label key={key} className={fieldLabel}>
              <span className="block">{fill(texts.inCurrency, { figure: texts[key], currency })}</span>
              <input
                className={field}
                value={typed[key]}
                onChange={(event) => setTyped({ ...typed, [key]: event.target.value })}
                inputMode="decimal"
                maxLength={30}
                autoComplete="off"
              />
            </label>
          ))}
          <button type="submit" className={secondaryButton} disabled={isBusy}>
            {m.properties.save}
          </button>
        </form>
      </Disclosure>
      <Notice {...outcome} />
    </section>
  );
}
