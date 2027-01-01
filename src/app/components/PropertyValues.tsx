"use client";

import { useState, type FormEvent } from "react";
import { fill, formatDay, type Messages } from "@/lib/i18n";
import { parseAmount, VALUE_SOURCES, type ValueSource } from "@/lib/properties";
import { Confirm } from "./Confirm";
import { Amount } from "./Amount";
import { Disclosure } from "./Disclosure";
import { Explained } from "./Explained";
import { Notice } from "./Notice";
import { RemoveButton } from "./RemoveButton";
import { Select } from "./Select";
import { field, fieldLabel, heading, list, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

/** What a property was worth over time, newest first, and a form for a new value. */
export function PropertyValues({
  id,
  currency,
  values,
  today,
  messages: m,
}: {
  id: string;
  currency: string;
  values: { day: string; value: string; source: ValueSource }[];
  today: string;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState(today);
  const [source, setSource] = useState<ValueSource>("estimate");
  const texts = m.properties;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      const value = parseAmount(amount);
      if (value === null || /^0\.00$/.test(value)) {
        return { text: texts.amountWrong, isError: true };
      }
      await send("POST", `/api/properties/${id}/values`, { day, value, source });
      setAmount("");
      return { text: texts.saved };
    });
  };
  const remove = (which: string) => {
    act(async () => {
      await send("DELETE", `/api/properties/${id}/values`, { day: which });
      return { text: texts.valueRemoved };
    });
  };

  return (
    <section className="space-y-3">
      <h2 className={heading}>
        <Explained title={texts.valuesTitle} closeLabel={m.common.close}>
          <p>{texts.valuesHint}</p>
        </Explained>
      </h2>
      {values.length > 0 && (
        <ul className={list}>
          {values.map((each) => (
            <li key={each.day} className="flex items-center justify-between gap-3 px-4 py-2 text-sm text-rock-800">
              <span className="min-w-0">
                <span className="block text-rock-900">{formatDay(each.day, m)}</span>{" "}
                <span className="block text-rock-600">{texts.sources[each.source]}</span>
              </span>{" "}
              <span className="flex shrink-0 items-center gap-2">
                <span className="font-medium text-rock-900">
                  <Amount amount={each.value} currency={currency} messages={m} />
                </span>
                <Confirm
                  question={{
                    ...texts.confirmRemoveValue,
                    title: fill(texts.confirmRemoveValue.title, { day: formatDay(each.day, m) }),
                  }}
                  cancelLabel={m.common.cancel}
                  onConfirm={() => remove(each.day)}
                  trigger={(ask) => (
                    <RemoveButton
                      label={fill(texts.removeValue, { day: formatDay(each.day, m) })}
                      disabled={isBusy}
                      onClick={ask}
                    />
                  )}
                />
              </span>
            </li>
          ))}
        </ul>
      )}
      <Disclosure title={texts.addValue} isOpen={values.length === 0}>
        <form onSubmit={submit} className="space-y-4">
          <label className={fieldLabel}>
            <span className="block">{fill(texts.amount, { currency })}</span>
            <input
              className={field}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              inputMode="decimal"
              maxLength={30}
              autoComplete="off"
              required
            />
          </label>
          <label className={fieldLabel}>
            <span className="block">{texts.day}</span>
            <input
              type="date"
              className={field}
              value={day}
              max={today}
              onChange={(event) => setDay(event.target.value)}
              required
            />
          </label>
          <label className={fieldLabel}>
            <span className="block">{texts.source}</span>
            <Select value={source} onChange={(event) => setSource(event.target.value as ValueSource)}>
              {VALUE_SOURCES.map((key) => (
                <option key={key} value={key}>
                  {texts.sources[key]}
                </option>
              ))}
            </Select>
          </label>
          <button type="submit" className={secondaryButton} disabled={isBusy}>
            {texts.save}
          </button>
        </form>
      </Disclosure>
      <Notice {...outcome} />
    </section>
  );
}
