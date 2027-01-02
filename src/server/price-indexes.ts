/** Consumer price indexes, for index rents. They are public, so they need no check of who asks. */
import "server-only";
import { and, desc, eq, max } from "drizzle-orm";
import { z } from "zod";
import { parseGermanIndex, parseSwissIndex } from "@/lib/price-index-files";
import {
  hasIndex,
  INDEX_COUNTRIES,
  indexKey,
  type IndexChange,
  type IndexChanges,
  type IndexCountry,
  type IndexValue,
} from "@/lib/price-indexes";
import type { PropertyCountry } from "@/lib/properties";
import type { Rent } from "@/lib/tenancies";
import { inTransaction, withDb } from "@/server/db/client";
import { priceIndexes } from "@/server/db/schema";

const SWISS_ASSETS = "https://dam-api.bfs.admin.ch/hub/api/dam/assets";
/** The data of the inflation calculator. Each release has an ID of its own, which this number finds. */
const SWISS_NUMBER = "ds-q-05.02-lik-app-state";
/** All items, not seasonally adjusted, 2020 = 100. A new base gets a new key, and this series ends. */
const GERMAN_SERIES =
  "https://api.statistiken.bundesbank.de/rest/data/BBDP1/M.DE.N.VPI.C.A00000.I20.A?format=csv&lang=en";

async function load(url: string) {
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(60_000) });
  if (!response.ok) {
    throw new Error(`${new URL(url).host} answered ${response.status}`);
  }
  return response.text();
}

const assets = z.object({ data: z.tuple([z.object({ ids: z.object({ damId: z.int() }) })]) });

const LOAD: Record<IndexCountry, () => Promise<IndexValue[]>> = {
  CH: async () => {
    const found = assets.parse(JSON.parse(await load(`${SWISS_ASSETS}?language=de&orderNr=${SWISS_NUMBER}`)));
    return parseSwissIndex(await load(`${SWISS_ASSETS}/${found.data[0].ids.damId}/master`));
  },
  DE: async () => parseGermanIndex(await load(GERMAN_SERIES)),
};

/** Stores what is new. Asks only if last month's value is missing, as a month is published once it is over. */
async function update(country: IndexCountry, now: Date): Promise<boolean> {
  const [stored] = await withDb((db) =>
    db
      .select({ month: max(priceIndexes.month) })
      .from(priceIndexes)
      .where(eq(priceIndexes.country, country)),
  );
  const latest = stored?.month ?? "";
  const lastMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  if (latest >= lastMonth) {
    return false;
  }
  const values = await LOAD[country]();
  if (!values.some(({ month }) => month > latest)) {
    return false;
  }
  // Published values stay as they are, and Vercel may start the same run twice.
  await inTransaction((db) =>
    db
      .insert(priceIndexes)
      .values(values.map((value) => ({ country, ...value })))
      .onConflictDoNothing(),
  );
  return true;
}

/** Returns the countries with new values. An error with one doesn't keep the other from being stored. */
export async function updateIndexes(now = new Date()): Promise<IndexCountry[]> {
  const results = await Promise.allSettled(INDEX_COUNTRIES.map((country) => update(country, now)));
  const failed = results.find((result) => result.status === "rejected");
  if (failed) {
    throw failed.reason;
  }
  return INDEX_COUNTRIES.filter((_, i) => {
    const result = results[i];
    return result?.status === "fulfilled" && result.value;
  });
}

/** From a month to the latest one, on the newest base that has both: the one in use then. Null without a value. */
const indexSince = (country: IndexCountry, month: string): Promise<IndexChange | null> =>
  withDb(async (db) => {
    const [from] = await db
      .select()
      .from(priceIndexes)
      .where(and(eq(priceIndexes.country, country), eq(priceIndexes.month, month)))
      .orderBy(desc(priceIndexes.base))
      .limit(1);
    if (!from) {
      return null;
    }
    const [to = from] = await db
      .select()
      .from(priceIndexes)
      .where(and(eq(priceIndexes.country, country), eq(priceIndexes.base, from.base)))
      .orderBy(desc(priceIndexes.month))
      .limit(1);
    return {
      base: from.base,
      from: { month: from.month, value: from.value },
      to: { month: to.month, value: to.value },
    };
  });

/** For all index rents of these tenancies. */
export async function indexChanges(
  tenancies: { rents: Rent[] }[],
  properties: { id: string; country: PropertyCountry }[],
): Promise<IndexChanges> {
  const needed = new Map<string, { country: IndexCountry; month: string }>();
  for (const { propertyId, indexMonth: month } of tenancies.flatMap(({ rents }) => rents)) {
    const country = properties.find(({ id }) => id === propertyId)?.country;
    if (month !== null && country && hasIndex(country)) {
      needed.set(indexKey(country, month), { country, month });
    }
  }
  return Object.fromEntries(
    await Promise.all(
      [...needed].map(async ([key, { country, month }]) => [key, await indexSince(country, month)] as const),
    ),
  );
}
