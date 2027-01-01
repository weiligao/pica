import { fill, type Messages } from "@/lib/i18n";
import { parseAmount } from "@/lib/properties";
import type { Rent } from "@/lib/tenancies";
import { field, fieldLabel } from "./styles";

export interface RentedProperty {
  id: string;
  name: string;
}

/** As typed, per property. One that isn't in it isn't rented. */
export type TypedRents = Record<string, { net: string; additionalCosts: string }>;
export const NO_RENT = { net: "", additionalCosts: "" };

/** Null if an amount is none. */
export function parseRents(typed: TypedRents): Rent[] | null {
  const parsed = Object.entries(typed).map(([propertyId, { net, additionalCosts }]) => ({
    propertyId,
    net: parseAmount(net),
    additionalCosts: additionalCosts.trim() === "" ? "0.00" : parseAmount(additionalCosts),
  }));
  const rents = parsed.flatMap(({ propertyId, net, additionalCosts }) =>
    net === null || additionalCosts === null
      ? []
      : [{ propertyId, net, additionalCosts: additionalCosts === "0.00" ? null : additionalCosts }],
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
  const amounts = (id: string) => {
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
      <div className="flex flex-wrap items-end gap-3">
        {input("net", texts.netOf)}
        {input("additionalCosts", texts.costsOf)}
      </div>
    );
  };
  return (
    <>
      {rented.map(({ id, name }) => (
        <fieldset key={id} className="space-y-2">
          <legend className="text-sm font-semibold break-words text-rock-900">{name}</legend>
          {amounts(id)}
        </fieldset>
      ))}
      {others.map(({ id, name }) => (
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
              {amounts(id)}
            </div>
          )}
        </div>
      ))}
    </>
  );
}
