/** The official consumer price indexes that index rents follow: LIK in Switzerland, VPI in Germany. */

export const INDEX_COUNTRIES = ["CH", "DE"] as const;
export type IndexCountry = (typeof INDEX_COUNTRIES)[number];
export const MONTH_FORMAT = /^\d{4}-(0[1-9]|1[0-2])$/;

export const hasIndex = (country: string): country is IndexCountry =>
  (INDEX_COUNTRIES as readonly string[]).includes(country);

/** `base` is when the index was 100: a month such as "2020-12", or a year. */
export interface IndexValue {
  base: string;
  month: string;
  value: string;
}

/** From one month to the latest one, both on the same base. */
export interface IndexChange {
  base: string;
  from: { month: string; value: string };
  to: { month: string; value: string };
}

/** Per country and month, as `indexKey` names them. Null if there is no value for the month. */
export type IndexChanges = Record<string, IndexChange | null>;
export const indexKey = (country: string, month: string) => `${country} ${month}`;
