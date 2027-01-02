import type { Messages } from "./i18n";
import type { Residency } from "./taxes";

/** Such as "Schweiz, Kanton Bern". */
export const placeOf = ({ country, canton }: Pick<Residency, "country" | "canton">, { properties, taxes }: Messages) =>
  [properties.countries[country], ...(canton ? [`${taxes.canton} ${taxes.cantons[canton]}`] : [])].join(", ");
