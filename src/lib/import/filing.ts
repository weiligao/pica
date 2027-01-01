import type { AccountType } from "@/lib/accounts";
import { de } from "@/lib/i18n/de";

/** Where a file goes in the family's storage, relative to its folder for finances. Names there are always German. */
export interface Filing {
  name: string;
  folder: string;
}

export const INBOX = "Inbox";
export const PENDING_FOLDER = `${INBOX}/Pending`;
export const DUPLICATES_FOLDER = "Duplikate";

/** What an account's folder and files are called for good, whatever it is called in Pica later. */
export const fileLabel = (type: AccountType, digits: string, currency: string) =>
  `${de.accountTypes[type]} ${digits} ${currency}`;

/** `bank` only has characters a folder may have (`statementReading`). */
export const statementFiling = (bank: string, label: string, lastDay: string): Filing => ({
  name: `${lastDay} ${bank} ${label} Kontoauszug.pdf`,
  folder: `Banken/${bank}/${label}/${lastDay.slice(0, 4)}`,
});
