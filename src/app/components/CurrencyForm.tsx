"use client";

import { useState, type FormEvent } from "react";
import { TOTAL_CURRENCIES, type TotalCurrency } from "@/lib/currency";
import type { Messages } from "@/lib/i18n";
import { Notice } from "./Notice";
import { Select } from "./Select";
import { heading, hint, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

/** Which currency the signed-in person sees totals in. */
export function CurrencyForm({ current, messages: m }: { current: TotalCurrency; messages: Messages }) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const [wanted, setWanted] = useState(current);
  const texts = m.profile;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      await send("PATCH", "/api/profile", { totalsCurrency: wanted });
      return { text: texts.currencySaved };
    });
  };
  return (
    <form onSubmit={submit} className="mb-8 space-y-3">
      <h2 className={heading}>
        <label htmlFor="currency">{texts.currencyTitle}</label>
      </h2>
      <p id="currency-hint" className={hint}>
        {texts.currencyHint}
      </p>
      <Select
        id="currency"
        value={wanted}
        onChange={(event) => setWanted(event.target.value as TotalCurrency)}
        aria-describedby="currency-hint"
      >
        {TOTAL_CURRENCIES.map((currency) => (
          <option key={currency} value={currency}>
            {texts.currencies[currency]}
          </option>
        ))}
      </Select>
      <button type="submit" className={secondaryButton} disabled={isBusy}>
        {texts.saveCurrency}
      </button>
      <Notice {...outcome} />
    </form>
  );
}
