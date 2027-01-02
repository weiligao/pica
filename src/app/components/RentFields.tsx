import { fill, type Messages } from "@/lib/i18n";
import { parseIndexMonth } from "@/lib/index-rent";
import { hasIndex } from "@/lib/price-indexes";
import { parseAmount } from "@/lib/properties";
import type { PropertyCountry } from "@/lib/properties";
import type { Rent } from "@/lib/tenancies";
import { field, fieldLabel } from "./styles";

export interface RentedProperty {
  id: string;
  name: string;
  country: PropertyCountry;
}

interface TypedRent {
  net: string;
  additionalCosts: string;
  /** Null if it is no index rent. */
  indexMonth: string | null;
}
/** As typed, per property. One that isn't in it isn't rented. */
export type TypedRents = Record<string, TypedRent>;
export const NO_RENT: TypedRent = { net: "", additionalCosts: "", indexMonth: null };

/** Null if an amount or a month is none. */
export function parseRents(typed: TypedRents): Rent[] | null {
  const parsed = Object.entries(typed).map(([propertyId, { net, additionalCosts, indexMonth }]) => ({
    propertyId,
    indexMonth: indexMonth === null ? null : parseIndexMonth(indexMonth),
    isWrongMonth: indexMonth !== null && parseIndexMonth(indexMonth) === null,
    net: parseAmount(net),
    additionalCosts: additionalCosts.trim() === "" ? "0.00" : parseAmount(additionalCosts),
  }));
  const rents = parsed.flatMap(({ propertyId, net, additionalCosts, indexMonth, isWrongMonth }) =>
    net === null || additionalCosts === null || isWrongMonth
      ? []
      : [{ propertyId, net, additionalCosts: additionalCosts === "0.00" ? null : additionalCosts, indexMonth }],
  );
  return rents.length === parsed.length ? rents : null;
}

/** The rent of each property, and others the tenant may rent too. */
export function RentFields({
  rented,
  others,
  currency,
  value,
  onChange,
  messages: m,
}: {
  /** Always with a rent. */
  rented: RentedProperty[];
  /** With one only if somebody says so. */
  others: RentedProperty[];
  currency: string;
  value: TypedRents;
  onChange: (value: TypedRents) => void;
  messages: Messages;
}) {
  const texts = m.tenancies;
  const amounts = ({ id, country }: RentedProperty) => {
    const typed = value[id] ?? NO_RENT;
    const input = (key: "net" | "additionalCosts", label: string) => (
      <label className={`${fieldLabel} min-w-0 flex-1 basis-48`}>
        <span className="block">{fill(label, { currency })}</span>
        <input
          className={field}
          value={typed[key]}
          onChange={(event) => onChange({ ...value, [id]: { ...typed, [key]: event.target.value } })}
          inputMode="decimal"
          maxLength={30}
          autoComplete="off"
          required={key === "net"}
        />
      </label>
    );
    return (
      <>
        <div className="flex flex-wrap items-end gap-3">
          {input("net", texts.netOf)}
          {input("additionalCosts", texts.costsOf)}
        </div>
        {hasIndex(country) && (
          <label className="flex min-h-6 items-center gap-2 text-sm text-rock-900">
            <input
              type="checkbox"
              className="size-5 shrink-0 accent-accent"
              checked={typed.indexMonth !== null}
              onChange={(event) =>
                onChange({ ...value, [id]: { ...typed, indexMonth: event.target.checked ? "" : null } })
              }
            />
            {texts.isIndexRent}
          </label>
        )}
        {typed.indexMonth !== null && (
          <label className={fieldLabel}>
            <span className="block">{texts.indexMonth}</span>
            <input
              className={field}
              value={typed.indexMonth}
              onChange={(event) => onChange({ ...value, [id]: { ...typed, indexMonth: event.target.value } })}
              maxLength={7}
              autoComplete="off"
              required
            />
          </label>
        )}
      </>
    );
  };
  return (
    <>
      {rented.map((property) => (
        <fieldset key={property.id} className="space-y-2">
          <legend className="text-sm font-semibold break-words text-rock-900">{property.name}</legend>
          {amounts(property)}
        </fieldset>
      ))}
      {others.map(({ id, name, country }) => (
        <div key={id} className="space-y-2">
          <label className="flex min-h-6 items-center gap-2 text-sm break-words text-rock-900">
            <input
              type="checkbox"
              className="size-5 shrink-0 accent-accent"
              checked={id in value}
              onChange={(event) => {
                const { [id]: _removed, ...rest } = value;
                onChange(event.target.checked ? { ...value, [id]: NO_RENT } : rest);
              }}
            />
            {fill(texts.alsoRents, { name })}
          </label>
          {id in value && (
            <div role="group" aria-label={name}>
              {amounts({ id, name, country })}
            </div>
          )}
        </div>
      ))}
    </>
  );
}
