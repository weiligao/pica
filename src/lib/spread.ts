import type { AccountType } from "./accounts";
import { inOneCurrency, type Rates, type Sum, type TotalCurrency } from "./currency";
import { byHolder, totals } from "./family";
import { fromCents, toCents } from "./import/amounts";

interface Account {
  type: AccountType;
  currency: string;
  holder: { id: string; name: string } | null;
  balance: string;
}

/** Each balance by itself. Converted like this, every way to group the accounts gives the same total, to the cent. */
export const balances = (accounts: { currency: string; balance: string | null }[]): Sum[] =>
  accounts.flatMap(({ currency, balance }) => (balance === null ? [] : [{ currency, sum: balance }]));

/**
 * How the money is spread, in one currency. An account in the minus is a debt, whatever its type, and counts in no
 * share. Null if a rate is missing.
 */
export function spread<A extends Account>(accounts: A[], self: string, currency: TotalCurrency, rates: Rates | null) {
  const valued = accounts.flatMap((account) => {
    const converted = inOneCurrency([balances([account])], currency, rates);
    return converted ? [{ ...account, value: toCents(converted.total) }] : [];
  });
  if (valued.length < accounts.length) {
    return null;
  }
  type Valued = (typeof valued)[number];
  const add = (group: Valued[]) => group.reduce((total, { value }) => total + value, BigInt(0));
  const sumUp = (group: Valued[]) => ({ converted: fromCents(add(group)), sums: totals(group) });

  const assets = valued.filter(({ balance }) => toCents(balance) > BigInt(0));
  const debts = valued.filter(({ balance }) => toCents(balance) < BigInt(0));
  const all = add(assets);
  const part = (group: Valued[]) => ({
    ...sumUp(group),
    /** In whole percent of all assets, rounded. */
    share: all === BigInt(0) ? 0 : Number((add(group) * BigInt(200) + all) / (all * BigInt(2))),
  });
  /** The largest part first. */
  const by = <Key extends "type" | "currency">(key: Key) =>
    [...Map.groupBy(assets, (account) => account[key])]
      .sort(([, a], [, b]) => compare(add(b), add(a)))
      .map(([value, group]) => ({ [key]: value, ...part(group) }) as Record<Key, A[Key]> & ReturnType<typeof part>);

  return {
    assets: sumUp(assets),
    debts: sumUp(debts),
    together: sumUp(valued),
    byType: by("type"),
    byHolder: byHolder(assets, self).map((group) => ({ holder: group.holder, ...part(group.accounts) })),
    byCurrency: by("currency"),
    /** The largest debt first. */
    debtAccounts: debts
      .sort((a, b) => compare(a.value, b.value))
      .map(({ value, ...account }) => ({ ...account, converted: fromCents(value) })),
  };
}

const compare = (a: bigint, b: bigint) => (a < b ? -1 : Number(a > b));

/** Accounts by the day their balance is from, the latest first. */
export const byDay = <A extends { balanceDay: string }>(accounts: A[]) =>
  [...Map.groupBy(accounts, ({ balanceDay }) => balanceDay)]
    .map(([day, group]) => ({ day, accounts: group }))
    .sort((a, b) => b.day.localeCompare(a.day));
