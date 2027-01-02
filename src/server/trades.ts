/** What happened in depots, and what they earned and cost. Everybody in the family sees all of it (`asUser`). */
import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { inCurrency } from "@/lib/flows";
import { fromCents } from "@/lib/import/amounts";
import { priceGains } from "@/lib/price-gains";
import { securityReturns, wholeReturn, yearlyReturns } from "@/lib/returns";
import { withoutRepeats } from "@/lib/trades";
import { ratesForPayments } from "@/server/currencies";
import { asUser } from "@/server/db/client";
import { holdingClasses, holdings, instruments, statements, trades } from "@/server/db/schema";
import { classOfHolding } from "@/server/holdings";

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

/** What these accounts held on the day of each statement that says so, by account. */
const heldBy = (userId: string, accountIds: string[]) =>
  asUser(userId, async (db) => {
    const rows = await db
      .select({
        accountId: statements.accountId,
        day: statements.lastDay,
        position: {
          ...{ name: holdings.name, isin: holdings.isin, class: classOfHolding },
          ...{ units: holdings.units, value: holdings.value, price: holdings.price, currency: holdings.currency },
          ...{ isPriceInPercent: holdings.isPriceInPercent, purchasePrice: holdings.purchasePrice },
        },
      })
      .from(statements)
      // None if nothing was left.
      .leftJoin(holdings, eq(holdings.statementId, statements.id))
      .leftJoin(holdingClasses, eq(holdingClasses.isin, holdings.isin))
      .leftJoin(instruments, eq(instruments.isin, holdings.isin))
      .where(and(inArray(statements.accountId, accountIds), eq(statements.kind, "holdings")));
    const byAccount = Map.groupBy(rows, ({ accountId }) => accountId);
    return new Map(
      [...byAccount].map(([accountId, own]) => [
        accountId,
        [...Map.groupBy(own, ({ day }) => day)].map(([day, ofDay]) => ({
          day,
          positions: ofDay.flatMap(({ position }) => position ?? []),
        })),
      ]),
    );
  });

/**
 * What a depot earned and cost since its first statement and in each year, and all that happened in it, the newest
 * first.
 */
export async function returnsOf(userId: string, { id, currency }: { id: string; currency: string }) {
  const all = await tradesOf(userId, [id]);
  const snapshots = (await heldBy(userId, [id])).get(id) ?? [];
  const valued = await inCurrencyOf(currency, all);
  return {
    whole: wholeReturn(snapshots, valued),
    years: yearlyReturns(snapshots, valued),
    trades: all.reverse(),
  };
}

/** What these accounts held and traded, also in one currency with the rate of each day, so that they compare. */
async function depotsIn<A extends { id: string; currency: string }>(userId: string, accounts: A[], currency: string) {
  const ids = accounts.map(({ id }) => id);
  const [all, held] = [await tradesOf(userId, ids), await heldBy(userId, ids)];
  const valued = await inCurrencyOf(currency, all);
  const days = accounts.flatMap((account) =>
    (held.get(account.id) ?? []).map(({ day }) => ({ day, currency: account.currency })),
  );
  const rates = await ratesForPayments(days, currency);
  return accounts.map((account) => {
    const snapshots = held.get(account.id) ?? [];
    const converted = snapshots.map(({ day, positions }) => ({
      day,
      positions: inCurrency(
        positions.map((position) => ({ ...position, day, currency: account.currency, sum: position.value })),
        currency,
        rates,
      ),
    }));
    return {
      account,
      snapshots,
      trades: all.filter((trade) => trade.accountId === account.id),
      /** Whether there is a rate for each statement. Without one, its values are wrong. */
      hasRates: converted.every(({ positions }) => positions.every(({ cents }) => cents !== null)),
      inTotals: converted.map(({ day, positions }) => ({
        day,
        positions: positions.map(({ cents, ...position }) => ({ ...position, value: fromCents(cents ?? BigInt(0)) })),
      })),
      valued: valued.filter((_, i) => all[i]?.accountId === account.id),
    };
  });
}

/** What each security in these accounts earned, in each year and over the whole time. Next to it, its gains by price. */
export async function rankedSecurities<A extends { id: string; currency: string }>(
  userId: string,
  accounts: A[],
  currency: string,
) {
  const depots = await depotsIn(userId, accounts, currency);
  return depots.flatMap(({ account, snapshots, trades: own, hasRates, inTotals, valued }) => {
    const gains = priceGains(snapshots, own);
    return securityReturns(inTotals, valued).map((each) => ({
      ...each,
      account,
      result: hasRates ? each.result : null,
      gains: gains.get(each.key) ?? null,
    }));
  });
}

/** What each of these accounts earned in each year, if it has statements that say what it held. */
export const depotYears = async <A extends { id: string; currency: string }>(
  userId: string,
  accounts: A[],
  currency: string,
) =>
  (await depotsIn(userId, accounts, currency))
    .filter(({ snapshots }) => snapshots.length > 0)
    .map(({ account, hasRates, inTotals, valued }) => ({
      account,
      years: yearlyReturns(inTotals, valued).map((each) => ({ ...each, result: hasRates ? each.result : null })),
    }));
