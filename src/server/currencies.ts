/** Exchange rates, and the currency each person sees totals in. Rates are public, so they need no check of who asks. */
import "server-only";
import { and, asc, eq, gte, inArray, lte, max, min } from "drizzle-orm";
import { TOTAL_CURRENCIES, type Rates, type TotalCurrency } from "@/lib/currency";
import { parseEcbRates } from "@/lib/ecb-rates";
import { addDays } from "@/lib/import/periods";
import { inTransaction, withDb } from "@/server/db/client";
import { exchangeRates, users } from "@/server/db/schema";

const ECB = "https://www.ecb.europa.eu/stats/eurofxref/";
/** The first day with a rate for the renminbi. The bank's own rates start in 1999. */
const FIRST_DAY = "2005-04-01";
/** The short file goes back 90 days; some are left over, in case it is a little shorter. */
const SHORT_FILE_MS = 80 * 24 * 60 * 60 * 1000;
/** Postgres takes at most 65,535 values at once, and a rate has three. */
const ROWS_AT_ONCE = 10_000;

/**
 * Stores what the European Central Bank has published since the latest stored day, and what is missing between
 * `FIRST_DAY` and the earliest one. Returns the number of new days. An error leaves the stored rates as they were; the next run catches up.
 */
export async function updateRates(now = new Date()): Promise<number> {
  const [stored] = await withDb((db) =>
    db.select({ earliest: min(exchangeRates.day), latest: max(exchangeRates.day) }).from(exchangeRates),
  );
  const { earliest = null, latest = null } = stored ?? {};
  const isComplete = earliest !== null && earliest <= FIRST_DAY;
  const isRecent = latest !== null && new Date(latest).getTime() > now.getTime() - SHORT_FILE_MS;
  const response = await fetch(`${ECB}${isComplete && isRecent ? "eurofxref-hist-90d.xml" : "eurofxref-hist.xml"}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) {
    throw new Error(`The European Central Bank answered ${response.status}`);
  }
  const days = parseEcbRates(await response.text()).filter(
    ({ day }) => day >= FIRST_DAY && (earliest === null || latest === null || day < earliest || day > latest),
  );
  const rows = days.flatMap(({ day, perEuro }) =>
    Object.entries(perEuro).map(([currency, perEuroRate]) => ({ day, currency, perEuro: perEuroRate })),
  );
  await inTransaction(async (db) => {
    for (let i = 0; i < rows.length; i += ROWS_AT_ONCE) {
      // Vercel may start the same run twice.
      await db
        .insert(exchangeRates)
        .values(rows.slice(i, i + ROWS_AT_ONCE))
        .onConflictDoNothing();
    }
  });
  return days.length;
}

/** The rates of the latest day, or null before the first update. */
export const latestRates = (): Promise<Rates | null> =>
  withDb(async (db) => {
    const latest = db.select({ day: max(exchangeRates.day) }).from(exchangeRates);
    const rows = await db.select().from(exchangeRates).where(eq(exchangeRates.day, latest));
    const [first] = rows;
    return first
      ? { day: first.day, perEuro: Object.fromEntries(rows.map(({ currency, perEuro }) => [currency, perEuro])) }
      : null;
  });

/** Those that can be in a total: the ones totals are in first, then all with a rate. */
export const convertibleCurrencies = async (): Promise<string[]> => [
  ...new Set([...TOTAL_CURRENCIES, ...Object.keys((await latestRates())?.perEuro ?? {}).sort()]),
];

/** The rates of these currencies on every day there are some, the oldest first. */
const ratesBetween = (firstDay: string, lastDay: string, currencies: string[]): Promise<Rates[]> =>
  withDb(async (db) => {
    const rows = await db
      .select()
      .from(exchangeRates)
      .where(
        and(
          gte(exchangeRates.day, firstDay),
          lte(exchangeRates.day, lastDay),
          inArray(exchangeRates.currency, currencies),
        ),
      )
      .orderBy(asc(exchangeRates.day));
    return [...Map.groupBy(rows, ({ day }) => day)].map(([day, ofDay]) => ({
      day,
      perEuro: Object.fromEntries(ofDay.map(({ currency, perEuro }) => [currency, perEuro])),
    }));
  });

/** Rates are only published on working days; this reaches back over the longest holidays. */
const DAYS_BEFORE = 10;

/** The rates to convert each of these payments with that of its day, or of the last one before it; the oldest first. */
export async function ratesForPayments(
  payments: { day: string; currency: string }[],
  currency: string,
): Promise<Rates[]> {
  const others = [...new Set(payments.map((payment) => payment.currency))].filter((each) => each !== currency);
  const days = payments.map(({ day }) => day).sort();
  const [first, last] = [days[0], days.at(-1)];
  return first && last && others.length > 0
    ? ratesBetween(addDays(first, -DAYS_BEFORE), last, [...others, currency])
    : [];
}

/** The rates of these currencies on a day, or on the last one before it. Null if there are none. */
export const ratesOn = async (day: string, currencies: string[]): Promise<Rates | null> =>
  (await ratesBetween(addDays(day, -DAYS_BEFORE), day, currencies)).at(-1) ?? null;

export const totalsCurrencyOf = (userId: string): Promise<TotalCurrency> =>
  withDb(async (db) => {
    const [user] = await db.select({ currency: users.totalsCurrency }).from(users).where(eq(users.id, userId));
    return user?.currency ?? "CHF";
  });

export const setTotalsCurrency = (userId: string, totalsCurrency: TotalCurrency) =>
  withDb((db) => db.update(users).set({ totalsCurrency }).where(eq(users.id, userId)));
