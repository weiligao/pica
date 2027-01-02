import { fromCents, toCents } from "./import/amounts";

interface Holder {
  id: string;
  name: string;
}

/** The viewer's own first, then each other person's by name, then those whose holder is still open. */
export function byHolder<Account extends { holder: Holder | null }>(accounts: Account[], self: string) {
  const groups = new Map<string | null, { holder: Holder | null; accounts: Account[] }>();
  for (const account of accounts) {
    const key = account.holder?.id ?? null;
    const group = groups.get(key) ?? { holder: account.holder, accounts: [] };
    group.accounts.push(account);
    groups.set(key, group);
  }
  const rank = ({ holder }: { holder: Holder | null }) => {
    if (!holder) {
      return 2;
    }
    return holder.id === self ? 0 : 1;
  };
  return [...groups.values()].sort(
    (a, b) => rank(a) - rank(b) || (a.holder?.name ?? "").localeCompare(b.holder?.name ?? "", "de"),
  );
}

/** The balances added up, one sum per currency. Accounts without a balance don't count. */
export function totals(accounts: { currency: string; balance: string | null }[]): { currency: string; sum: string }[] {
  const sums = new Map<string, bigint>();
  for (const { currency, balance } of accounts) {
    if (balance !== null) {
      sums.set(currency, (sums.get(currency) ?? BigInt(0)) + toCents(balance));
    }
  }
  return [...sums].map(([currency, sum]) => ({ currency, sum: fromCents(sum) }));
}

/** Whom a name printed by a bank probably means: the only person whose name is a word in it. */
export function likelyHolder(printedName: string | null, members: Holder[]): string | null {
  const words = (printedName ?? "").toLowerCase().split(/[^\p{L}]+/u);
  const [match, other] = members.filter(({ name }) => words.includes(name.toLowerCase()));
  return match && !other ? match.id : null;
}
