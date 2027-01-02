import type { AccountDetails } from "./accounts";
import type { Messages } from "./i18n";

/** Such as "·· 1234". Empty if no number is printed, as by some pension funds. */
export const accountDigits = ({ lastDigits }: { lastDigits: string }) => (lastDigits ? `·· ${lastDigits}` : "");

/** The name somebody chose, or the type's. */
export const accountName = ({ name, type }: Pick<AccountDetails, "name" | "type">, { accountTypes }: Messages) =>
  name ?? accountTypes[type];

/** Such as "Privatkonto ·· 1234". */
export const accountTitle = (account: Parameters<typeof accountName>[0] & { lastDigits: string }, m: Messages) =>
  `${accountName(account, m)} ${accountDigits(account)}`.trim();

/** Short names for a list of accounts, such as "Privatkonto ·· 1234". Two that would look the same have their line, too. */
export function shortNames(accounts: Parameters<typeof accountLine>[0][], messages: Messages): string[] {
  const names = accounts.map((account) => accountTitle(account, messages));
  return accounts.map((account, i) => {
    const name = names[i] ?? "";
    return names.indexOf(name) === names.lastIndexOf(name)
      ? name
      : `${accountName(account, messages)} · ${accountLine(account, messages)}`;
  });
}

/**
 * The line that tells accounts with the same name apart. The type is only needed once a chosen name replaces it. The bank
 * is null below a heading with its name.
 */
export function accountLine(
  account: Pick<AccountDetails, "name" | "type"> & { bank: string | null; lastDigits: string; currency: string },
  { accountTypes }: Messages,
) {
  const type = account.name ? accountTypes[account.type] : "";
  const digits = accountDigits(account);
  const parts = account.bank === null ? [`${type} ${digits}`] : [type, `${account.bank} ${digits}`];
  return [...parts, account.currency]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" · ");
}
