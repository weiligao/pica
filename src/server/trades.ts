/** What happened in depots, and what they earned and cost. Everybody in the family sees all of it (`asUser`). */
import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { inCurrency } from "@/lib/flows";
import { wholeReturn, yearlyReturns } from "@/lib/returns";
import { withoutRepeats } from "@/lib/trades";
import { ratesForPayments } from "@/server/currencies";
import { asUser } from "@/server/db/client";
import { holdings, statements, trades } from "@/server/db/schema";

/** Purchases, sales, payouts and fees of these accounts, the oldest first, each once: also if two documents have it. */
export const tradesOf = (userId: string, accountIds: string[]) =>
  asUser(userId, async (db) => {
    const all = await db
      .select()
      .from(trades)
      .where(inArray(trades.accountId, accountIds))
      .orderBy(asc(trades.day), asc(trades.documentId), asc(trades.position));
    return [...Map.groupBy(all, ({ accountId }) => accountId).values()].flatMap(withoutRepeats);
  });

/** In the account's currency, with the rate of each trade's day. Null without one. */
async function inCurrencyOf(currency: string, all: Awaited<ReturnType<typeof tradesOf>>) {
  const rates = await ratesForPayments(
    all.map(({ day, amountCurrency }) => ({ day, currency: amountCurrency })),
    currency,
  );
  const convertAll = (sumOf: (trade: (typeof all)[number]) => string) =>
    inCurrency(
      all.map((trade) => ({ day: trade.day, currency: trade.amountCurrency, sum: sumOf(trade) })),
      currency,
      rates,
    ).map(({ cents }) => cents);
  const amounts = convertAll(({ amount }) => amount ?? "0.00");
  const fees = convertAll((trade) => trade.fees);
  const swissTaxes = convertAll(({ swissTax }) => swissTax);
  const otherTaxes = convertAll(({ otherTax }) => otherTax);
  return all.map(({ kind, day, name, isin, units, amount }, i) => ({
    ...{ kind, day, name, isin, units },
    amount: amount === null ? null : (amounts[i] ?? null),
    fees: fees[i] ?? BigInt(0),
    taxes: (swissTaxes[i] ?? BigInt(0)) + (otherTaxes[i] ?? BigInt(0)),
    hasRate: amounts[i] !== null,
  }));
}

/** What a depot earned and cost since its first statement and in each year, and all that happened in it, the newest first. */
export async function returnsOf(userId: string, { id, currency }: { id: string; currency: string }) {
  const all = await tradesOf(userId, [id]);
  const held = await asUser(userId, (db) =>
    db
      .select({
        day: statements.lastDay,
        position: {
          ...{ name: holdings.name, isin: holdings.isin, class: holdings.class },
          ...{ units: holdings.units, value: holdings.value },
        },
      })
      .from(statements)
      // None if nothing was left.
      .leftJoin(holdings, eq(holdings.statementId, statements.id))
      .where(and(eq(statements.accountId, id), eq(statements.kind, "holdings"))),
  );
  const snapshots = [...Map.groupBy(held, ({ day }) => day)].map(([day, rows]) => ({
    day,
    positions: rows.flatMap(({ position }) => position ?? []),
  }));
  const valued = await inCurrencyOf(currency, all);
  return {
    whole: wholeReturn(snapshots, valued),
    years: yearlyReturns(snapshots, valued),
    trades: all.reverse(),
  };
}
