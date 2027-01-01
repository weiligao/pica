"use client";

import { MAX_NAME_LENGTH } from "@/lib/accounts";
import type { Messages } from "@/lib/i18n";
import {
  MAX_ADDRESS_LENGTH,
  PROPERTY_COUNTRIES,
  PROPERTY_KINDS,
  type PropertyCountry,
  type PropertyDetails,
  type PropertyKind,
} from "@/lib/properties";
import { Explained } from "./Explained";
import { Select } from "./Select";
import { field, fieldLabel } from "./styles";

/** What people can always change about a property. */
export function PropertyFields({
  value,
  messages: m,
  onChange,
}: {
  value: PropertyDetails;
  messages: Messages;
  onChange: (part: Partial<PropertyDetails>) => void;
}) {
  const texts = m.properties;
  return (
    <>
      <div className={fieldLabel}>
        <Explained title={texts.name} titleId="property-name" closeLabel={m.common.close}>
          <p>{texts.nameHint}</p>
        </Explained>
        <input
          className={field}
          value={value.name}
          onChange={(event) => onChange({ name: event.target.value })}
          pattern=".*\S.*"
          maxLength={MAX_NAME_LENGTH}
          autoComplete="off"
          aria-labelledby="property-name"
          required
        />
      </div>
      <label className={fieldLabel}>
        <span className="block">{texts.kind}</span>
        <Select value={value.kind} onChange={(event) => onChange({ kind: event.target.value as PropertyKind })}>
          {PROPERTY_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {texts.kinds[kind]}
            </option>
          ))}
        </Select>
      </label>
      <label className={fieldLabel}>
        <span className="block">{texts.address}</span>
        <input
          className={field}
          value={value.address ?? ""}
          onChange={(event) => onChange({ address: event.target.value })}
          maxLength={MAX_ADDRESS_LENGTH}
          autoComplete="off"
        />
      </label>
      <label className={fieldLabel}>
        <span className="block">{texts.country}</span>
        <Select
          value={value.country}
          onChange={(event) => onChange({ country: event.target.value as PropertyCountry })}
        >
          {PROPERTY_COUNTRIES.map((country) => (
            <option key={country} value={country}>
              {texts.countries[country]}
            </option>
          ))}
        </Select>
      </label>
    </>
  );
}
