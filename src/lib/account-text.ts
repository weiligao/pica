import type { AccountDetails } from "./accounts";
import type { Messages } from "./i18n";

/** The name somebody chose, or the type's. */
export const accountName = ({ name, type }: Pick<AccountDetails, "name" | "type">, { accountTypes }: Messages) =>
  name ?? accountTypes[type];

/** Short names for a list of accounts, such as "Privatkonto ·· 1234". Two that would look the same have their line, too. */
export function shortNames(accounts: Parameters<typeof accountLine>[0][], messages: Messages): string[] {
  const names = accounts.map((account) => `${accountName(account, messages)} ·· ${account.lastDigits}`);
  return accounts.map((account, i) => {
    const name = names[i] ?? "";
    return names.indexOf(name) === names.lastIndexOf(name)
      ? name
      : `${accountName(account, messages)} · ${accountLine(account, messages)}`;
  });
}

/** The line that tells accounts with the same name apart. The type is only needed once a chosen name replaces it. */
export const accountLine = (
  account: Pick<AccountDetails, "name" | "type"> & { bank: string; lastDigits: string; currency: string },
  { accountTypes }: Messages,
) =>
  [
    ...(account.name ? [accountTypes[account.type]] : []),
    `${account.bank} ·· ${account.lastDigits}`,
    account.currency,
  ].join(" · ");
