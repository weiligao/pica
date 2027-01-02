"use client";

import { useId, useState, type FormEvent } from "react";
import { fill, formatDay, type Messages } from "@/lib/i18n";
import { FIRST_YEAR, PROPERTY_COUNTRIES, type PropertyCountry } from "@/lib/properties";
import { placeOf } from "@/lib/tax-text";
import { CANTONS, type Canton, type Residency } from "@/lib/taxes";
import { Confirm } from "./Confirm";
import { Disclosure } from "./Disclosure";
import { Explained } from "./Explained";
import { Notice } from "./Notice";
import { RemoveButton } from "./RemoveButton";
import { Select } from "./Select";
import { field, fieldLabel, heading, list, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

/** Where somebody lives for taxes, newest first, and a form for a new place. */
export function TaxResidencies({
  person,
  residencies,
  today,
  messages: m,
}: {
  person: { id: string; name: string };
  residencies: Residency[];
  today: string;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const texts = m.taxes;
  const id = useId();
  const [firstDay, setFirstDay] = useState("");
  const [country, setCountry] = useState<PropertyCountry>("CH");
  const [canton, setCanton] = useState<Canton | "">("");
  const [hasOtherHome, setHasOtherHome] = useState(false);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      await send("POST", "/api/tax-residencies", {
        ...{ person: person.id, firstDay, country, hasOtherHome },
        canton: country === "CH" ? canton : null,
      });
      setFirstDay("");
      return { text: texts.saved };
    });
  };
  const remove = (which: string) => {
    act(async () => {
      await send("DELETE", `/api/tax-residencies/${which}`);
      return { text: texts.removed };
    });
  };

  return (
    <section className="space-y-3">
      <h2 className={heading}>
        <Explained title={fill(texts.residencyTitle, { name: person.name })} closeLabel={m.common.close}>
          <p>{texts.residencyHint}</p>
        </Explained>
      </h2>
      {residencies.length > 0 && (
        <ul className={list}>
          {residencies.map((each) => {
            const day = formatDay(each.firstDay, m);
            return (
              <li key={each.id} className="flex items-center justify-between gap-3 px-4 py-2 text-sm text-rock-800">
                <span className="min-w-0">
                  <span className="block text-rock-900">{placeOf(each, m)}</span>{" "}
                  <span className="block text-rock-600">{fill(texts.since, { day })}</span>{" "}
                  {each.hasOtherHome && <span className="block text-rock-600">{texts.otherHomeShort}</span>}
                </span>{" "}
                <Confirm
                  question={{ ...texts.confirmRemove, title: fill(texts.confirmRemove.title, { day }) }}
                  cancelLabel={m.common.cancel}
                  onConfirm={() => remove(each.id)}
                  trigger={(ask) => (
                    <RemoveButton label={fill(texts.removeResidency, { day })} disabled={isBusy} onClick={ask} />
                  )}
                />
              </li>
            );
          })}
        </ul>
      )}
      <Disclosure title={texts.addResidency} isOpen={residencies.length === 0}>
        <form onSubmit={submit} className="space-y-4">
          <label className={fieldLabel}>
            <span className="block">{texts.firstDay}</span>
            <input
              type="date"
              className={field}
              value={firstDay}
              min={`${FIRST_YEAR}-01-01`}
              max={today}
              onChange={(event) => setFirstDay(event.target.value)}
              required
            />
          </label>
          <label className={fieldLabel}>
            <span className="block">{texts.country}</span>
            <Select value={country} onChange={(event) => setCountry(event.target.value as PropertyCountry)}>
              {PROPERTY_COUNTRIES.map((key) => (
                <option key={key} value={key}>
                  {m.properties.countries[key]}
                </option>
              ))}
            </Select>
          </label>
          {country === "CH" && (
            <label className={fieldLabel}>
              <span className="block">{texts.canton}</span>
              <Select value={canton} onChange={(event) => setCanton(event.target.value as Canton)} required>
                <option value="">{texts.cantonChoose}</option>
                {CANTONS.map((key) => (
                  <option key={key} value={key}>
                    {texts.cantons[key]}
                  </option>
                ))}
              </Select>
            </label>
          )}
          <label htmlFor={`${id}-other`} className="flex items-start gap-3 text-sm text-rock-900">
            <input
              id={`${id}-other`}
              type="checkbox"
              className="mt-0.5 size-5 shrink-0 accent-accent"
              checked={hasOtherHome}
              onChange={(event) => setHasOtherHome(event.target.checked)}
            />
            <span>{texts.hasOtherHome}</span>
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
