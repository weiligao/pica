import { ACCOUNT_TYPES, type AccountDetails } from "./accounts";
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

/**
 * Each bank's accounts, by the banks' names. At a bank by type, as in the form's list, then by name, those without one
 * first.
 */
export function byBank<Account extends Pick<AccountDetails, "name" | "type"> & { bankId: string; bank: string }>(
  accounts: Account[],
) {
  const inOrder = accounts.toSorted(
    (a, b) =>
      ACCOUNT_TYPES.indexOf(a.type) - ACCOUNT_TYPES.indexOf(b.type) || (a.name ?? "").localeCompare(b.name ?? "", "de"),
  );
  const groups = new Map<string, { id: string; name: string; accounts: Account[] }>();
  for (const account of inOrder) {
    const { bankId: id, bank: name } = account;
    const group = groups.get(id) ?? { id, name, accounts: [] };
    group.accounts.push(account);
    groups.set(id, group);
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, "de"));
}

/** As on the page of accounts, and so in every list of them: by person, then bank. */
export const inListOrder = <Account extends Parameters<typeof byBank>[0][number] & { holder: Holder | null }>(
  accounts: Account[],
  self: string,
) => byHolder(accounts, self).flatMap((person) => byBank(person.accounts).flatMap((bank) => bank.accounts));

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
