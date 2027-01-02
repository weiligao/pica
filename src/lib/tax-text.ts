import { fill, type Messages } from "./i18n";
import type { Residency } from "./taxes";

/** Such as "Switzerland, canton of Bern". */
export function placeOf({ country, canton }: Pick<Residency, "country" | "canton">, { properties, taxes }: Messages) {
  const name = properties.countries[country];
  return canton ? fill(taxes.place, { country: name, canton: taxes.cantons[canton] }) : name;
}
