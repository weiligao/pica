/** What an index rent would be by the index today. The rules: § 557b BGB, and Art. 269b OR with Art. 17 VMWG. */
import { fromCents, toCents } from "./import/amounts";
import { addDays } from "./import/periods";
import { MONTH_FORMAT, type IndexChange, type IndexCountry } from "./price-indexes";
import { swissToday } from "./properties";
import type { Tenancy } from "./tenancies";

const tenths = (value: string) => BigInt(value.replace(".", ""));

/** Rounded down, as a rent may not rise more than the index. */
export const byIndex = (net: string, { from, to }: IndexChange) =>
  fromCents((toCents(net) * tenths(to.value)) / tenths(from.value));

/** The first day of the month that is `months` after a day's. */
function monthStart(day: string, months: number) {
  const date = new Date(day);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1)).toISOString().slice(0, 10);
}
const fromMonthStart = (day: string) => (day.endsWith("-01") ? day : monthStart(day, 1));

/** From when a property's net rent has been what it is on `firstDay`: later rows may only change the additional costs. */
function unchangedSince(rents: Tenancy["rents"], { propertyId, firstDay }: { propertyId: string; firstDay: string }) {
  const upTo = rents
    .filter((rent) => rent.propertyId === propertyId && rent.firstDay <= firstDay)
    .sort((a, b) => b.firstDay.localeCompare(a.firstDay));
  const changed = upTo.findIndex(({ net }) => net !== upTo[0]?.net);
  return upTo.at(changed === -1 ? -1 : changed - 1)?.firstDay ?? firstDay;
}

/** The first day a higher rent could apply if the tenant got the letter today. */
export function earliestRaise(
  country: IndexCountry,
  rents: Tenancy["rents"],
  rent: { propertyId: string; firstDay: string },
  today: string,
) {
  const since = unchangedSince(rents, rent);
  const [byNotice, byLastChange] =
    country === "DE"
      ? // The month after next, and a year without a change.
        [monthStart(today, 2), fromMonthStart(`${Number(since.slice(0, 4)) + 1}${since.slice(4)}`)]
      : // 30 days to the end of a month.
        [monthStart(addDays(today, 30), 1), fromMonthStart(since)];
  return byNotice > byLastChange ? byNotice : byLastChange;
}

/** A month as people type it, such as "3.2022". Null if it is none, or hasn't begun. */
export function parseIndexMonth(typed: string, today = swissToday()): string | null {
  const [, month = "", year = ""] = /^(\d{1,2})[./](\d{4})$/.exec(typed.trim()) ?? [];
  const parsed = `${year}-${month.padStart(2, "0")}`;
  return MONTH_FORMAT.test(parsed) && parsed <= today.slice(0, 7) ? parsed : null;
}
