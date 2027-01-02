"use client";

import { useState, type FormEvent } from "react";
import { ASSUMPTIONS, maxPercent, type Assumptions } from "@/lib/forecast";
import { fill, type Messages } from "@/lib/i18n";
import { parseAmount } from "@/lib/properties";
import { Notice } from "./Notice";
import { field, fieldLabel, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

/** Changes what all forecasts assume. */
export function AssumptionsForm({ assumptions, messages: m }: { assumptions: Assumptions; messages: Messages }) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const [typed, setTyped] = useState(assumptions);
  const texts = m.forecast;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      // A percentage is typed like an amount, with two decimals at most.
      const wanted = ASSUMPTIONS.map((key) => [key, parseAmount(typed[key])] as const);
      const wrong = wanted.find(([key, rate]) => rate === null || Number(rate) > maxPercent(key));
      if (wrong) {
        return {
          text: fill(texts.wrongRate, { name: texts.rates[wrong[0]], max: String(maxPercent(wrong[0])) }),
          isError: true,
        };
      }
      await send("POST", "/api/retirement", Object.fromEntries(wanted));
      return { text: texts.saved };
    });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      {ASSUMPTIONS.map((key) => (
        <label key={key} className={fieldLabel}>
          <span className="block">
            {fill(key === "payoutTax" ? texts.percentField : texts.rateField, { name: texts.rates[key] })}
          </span>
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
