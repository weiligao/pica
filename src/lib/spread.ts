import { countsInTotal, type AccountType } from "./accounts";
import { inOneCurrency, type Rates, type Sum, type TotalCurrency } from "./currency";
import { totals } from "./family";
import { isCash } from "./flows";
import type { HoldingClass } from "./holdings";
import { fromCents, toCents, type Cents } from "./import/amounts";

/** What an account holds, by class. */
export type Held = { class: HoldingClass; value: string }[];

interface Account {
  type: AccountType;
  currency: string;
  holder: { id: string; name: string } | null;
  balance: string;
  /** What it holds by class. Empty if that isn't known, undefined if it holds no securities. */
  held?: Held;
}

/** What money is in: a class, or "unknown". */
type AssetClass = HoldingClass | "unknown" | Insured;
/** Nobody knows what such a provider invests in, but the money isn't at a bank either. */
type Insured = "pension_fund" | "life_insurance";

/** Each balance by itself. Converted like this, every way to group the accounts gives the same total, to the cent. */
export const balances = (accounts: { currency: string; balance: string | null }[]): Sum[] =>
  accounts.flatMap(({ currency, balance }) => (balance === null ? [] : [{ currency, sum: balance }]));

/**
 * Divides an account's converted value by what it holds, to the cent: the largest part takes what rounding leaves. A
 * position in the minus, such as borrowed money, makes all others smaller alike.
 */
function byClassOf({ type, held, value }: Account & { value: Cents }): { class: AssetClass; value: Cents }[] {
  const parts = (held ?? [])
    .map((each) => ({ class: each.class, size: toCents(each.value) }))
    .filter(({ size }) => size > BigInt(0))
    .sort((a, b) => compare(b.size, a.size));
  const [largest, ...others] = parts;
  if (!largest) {
    if (type === "pension_fund" || type === "life_insurance") {
      return [{ class: type, value }];
    }
    // Without securities, a pension account is one with interest.
    const isMoney = held === undefined && type !== "other" && (isCash(type) || type === "pension");
    return [{ class: isMoney ? "cash" : "unknown", value }];
  }
  const all = parts.reduce((total, { size }) => total + size, BigInt(0));
  const smaller = others.map((part) => ({ class: part.class, value: (value * part.size) / all }));
  return [{ class: largest.class, value: smaller.reduce((rest, part) => rest - part.value, value) }, ...smaller];
}

/**
 * How the money is spread, in one currency. An account in the minus is a debt, whatever its type, and counts in no
 * share. Mortgages are apart from everything else. Null if a rate is missing.
 */
export function spread<A extends Account>(accounts: A[], currency: TotalCurrency, rates: Rates | null) {
  const valued = accounts.flatMap((account) => {
    const converted = inOneCurrency([balances([account])], currency, rates);
    return converted ? [{ ...account, value: toCents(converted.total) }] : [];
  });
  if (valued.length < accounts.length) {
    return null;
  }
  type Valued = (typeof valued)[number];
  const add = (group: Valued[]) => group.reduce((total, { value }) => total + value, BigInt(0));
  const shareOf = (size: Cents) => (all === BigInt(0) ? 0 : Number((size * BigInt(200) + all) / (all * BigInt(2))));
  const sumUp = (group: Valued[]) => ({ converted: fromCents(add(group)), sums: totals(group) });

  const counted = valued.filter(countsInTotal);
  const mortgages = valued.filter((account) => !countsInTotal(account));
  const assets = counted.filter(({ balance }) => toCents(balance) > BigInt(0));
  const debts = counted.filter(({ balance }) => toCents(balance) < BigInt(0));
  const all = add(assets);
  const part = (group: Valued[]) => ({
    ...sumUp(group),
    /** In whole percent of all assets, rounded. */
    share: shareOf(add(group)),
  });
  /** The largest part first. All accounts of a part have the same key, so the first one stands for it. */
  const by = (key: (account: Valued) => string) =>
    [...Map.groupBy(assets, key).values()]
      .flatMap((group) => group.slice(0, 1).map((first) => ({ first, size: add(group), ...part(group) })))
      .sort((a, b) => compare(b.size, a.size))
      .map(({ first, converted, sums, share }) => ({ first, converted, sums, share }));

  return {
    assets: sumUp(assets),
    debts: sumUp(debts),
    together: sumUp(counted),
    mortgages: sumUp(mortgages),
    byType: by(({ type }) => type).map(({ first, ...rest }) => ({ type: first.type, ...rest })),
    /** Also what depots and pension accounts hold, each by its class. */
    byClass: [...Map.groupBy(assets.flatMap(byClassOf), (part) => part.class)]
      .map(([key, group]) => ({ class: key, size: group.reduce((total, { value }) => total + value, BigInt(0)) }))
      .sort((a, b) => compare(b.size, a.size))
      .map(({ class: key, size }) => ({ class: key, converted: fromCents(size), share: shareOf(size) })),
    byHolder: by(({ holder }) => holder?.id ?? "").map(({ first, ...rest }) => ({ holder: first.holder, ...rest })),
    byCurrency: by((account) => account.currency).map(({ first, ...rest }) => ({ currency: first.currency, ...rest })),
    debtAccounts: largestDebtFirst(debts),
    mortgageAccounts: largestDebtFirst(mortgages),
  };
}

const largestDebtFirst = <A extends { value: Cents }>(accounts: A[]) =>
  [...accounts]
    .sort((a, b) => compare(a.value, b.value))
    .map(({ value, ...account }) => ({ ...account, converted: fromCents(value) }));

const compare = (a: bigint, b: bigint) => (a < b ? -1 : Number(a > b));

/** Accounts by the day their balance is from, the latest first. */
export const byDay = <A extends { balanceDay: string }>(accounts: A[]) =>
  [...Map.groupBy(accounts, ({ balanceDay }) => balanceDay)]
    .map(([day, group]) => ({ day, accounts: group }))
    .sort((a, b) => b.day.localeCompare(a.day));
