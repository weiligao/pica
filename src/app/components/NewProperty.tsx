"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import type { PropertyDetails } from "@/lib/properties";
import { Explained } from "./Explained";
import { Notice } from "./Notice";
import type { KnownPeople } from "./PersonSelect";
import { PropertyFields } from "./PropertyFields";
import { Select } from "./Select";
import { rowsOf, ShareFields, sharesOf } from "./ShareFields";
import { field, fieldLabel, primaryButton } from "./styles";
import { send, useAction } from "./useAction";

/** Adds a property, then shows it, as its value comes next. */
export function NewProperty({
  viewer,
  people,
  currencies,
  today,
  messages: m,
}: {
  /** The ID of who adds it, and probably owns it. */
  viewer: string;
  people: KnownPeople;
  /** Codes with their names. */
  currencies: [string, string][];
  today: string;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const router = useRouter();
  const [details, setDetails] = useState<PropertyDetails>({ name: "", kind: "flat", country: "CH", address: null });
  const [currency, setCurrency] = useState(currencies[0]?.[0] ?? "");
  const [firstDay, setFirstDay] = useState("");
  const [rows, setRows] = useState(() => rowsOf([{ owner: { id: viewer }, numerator: 1, denominator: 1 }], people));
  const texts = m.properties;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      const chosen = sharesOf(rows, m);
      if ("problem" in chosen) {
        return { text: chosen.problem, isError: true };
      }
      const { id } = await send<{ id: string }>("POST", "/api/properties", {
        ...details,
        currency,
        firstDay,
        shares: chosen.shares,
      });
      router.push(localePath(m.locale, `/properties/${id}`));
      return { text: texts.saved };
    });
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <PropertyFields
        value={details}
        messages={m}
        onChange={(part) => setDetails((current) => ({ ...current, ...part }))}
      />
      <div className={fieldLabel}>
        <Explained title={texts.currency} titleId="property-currency" closeLabel={m.common.close}>
          <p>{texts.currencyHint}</p>
        </Explained>
        <Select
          value={currency}
          onChange={(event) => setCurrency(event.target.value)}
          aria-labelledby="property-currency"
        >
          {currencies.map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </Select>
      </div>
      <label className={fieldLabel}>
        <span className="block">{texts.ownedSince}</span>
        <input
          type="date"
          className={field}
          value={firstDay}
          max={today}
          onChange={(event) => setFirstDay(event.target.value)}
          required
        />
      </label>
      <ShareFields rows={rows} people={people} isBusy={isBusy} messages={m} onChange={setRows} />
      <Notice {...outcome} />
      <button type="submit" className={primaryButton} disabled={isBusy}>
        {texts.save}
      </button>
    </form>
  );
}
