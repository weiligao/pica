"use client";

import { useState, type FormEvent } from "react";
import { MAX_PERCENT, RETURN_CLASSES, type Assumptions } from "@/lib/forecast";
import { fill, type Messages } from "@/lib/i18n";
import { parseAmount } from "@/lib/properties";
import { Notice } from "./Notice";
import { field, fieldLabel, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

const KEYS = ["inflation", ...RETURN_CLASSES] as const;

/** Changes what all forecasts assume. */
export function AssumptionsForm({ assumptions, messages: m }: { assumptions: Assumptions; messages: Messages }) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const [typed, setTyped] = useState(assumptions);
  const texts = m.forecast;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      // A percentage is typed like an amount, with two decimals at most.
      const wanted = KEYS.map((key) => [key, parseAmount(typed[key])] as const);
      if (wanted.some(([, rate]) => rate === null || Number(rate) > MAX_PERCENT)) {
        return { text: fill(texts.wrongRate, { max: String(MAX_PERCENT) }), isError: true };
      }
      await send("POST", "/api/retirement", Object.fromEntries(wanted));
      return { text: texts.saved };
    });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      {KEYS.map((key) => (
        <label key={key} className={fieldLabel}>
          <span className="block">{fill(texts.rateField, { name: texts.rates[key] })}</span>
          <input
            className={field}
            value={typed[key]}
            onChange={(event) => setTyped((current) => ({ ...current, [key]: event.target.value }))}
            inputMode="decimal"
            maxLength={6}
            autoComplete="off"
            required
          />
        </label>
      ))}
      <Notice {...outcome} />
      <button type="submit" className={secondaryButton} disabled={isBusy}>
        {texts.save}
      </button>
    </form>
  );
}
