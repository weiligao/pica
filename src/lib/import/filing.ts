import type { AccountType } from "@/lib/accounts";
import { de } from "@/lib/i18n/de";
import type { OtherKind, StatementKind } from "./document";
import { isCalendarPeriod, type Period } from "./periods";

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
  [de.accountTypes[type], digits, currency].filter(Boolean).join(" ");

/** From the label, which never changes, unlike the account's type. */
function statementName(kind: StatementKind, label: string): string {
  if (kind === "value") {
    return label.startsWith(de.accountTypes.life_insurance) ? "Versicherungsauszug" : "Vorsorgeausweis";
  }
  if (kind === "loan") {
    return "Zinsabrechnung";
  }
  return kind === "holdings" ? "Depotauszug" : "Kontoauszug";
}

/**
 * `bank` only has characters a folder may have (`statementReading`). The last day says enough about a month, quarter or
 * year, or about a single day; any other period also gets its first day.
 */
export function statementFiling(
  bank: string,
  label: string,
  statement: Pick<Period, "firstDay" | "lastDay"> & { kind: StatementKind },
): Filing {
  const { kind, firstDay, lastDay } = statement;
  const from = kind !== "movements" || isCalendarPeriod(statement) ? "" : ` ab ${firstDay}`;
  return {
    name: `${lastDay} ${bank} ${label} ${statementName(kind, label)}${from}.pdf`,
    folder: `Banken/${bank}/${label}/${lastDay.slice(0, 4)}`,
  };
}

/** A document with statements of several accounts for a day, next to none of them. It is named by the first label. */
export function sharedFiling(
  bank: string,
  labels: string[],
  statement: { lastDay: string; kind: StatementKind },
): Filing {
  const { kind, lastDay } = statement;
  const [label = ""] = [...labels].sort();
  return {
    name: `${lastDay} ${bank} ${label} und weitere ${statementName(kind, label)}.pdf`,
    folder: `Banken/${bank}/Mehrere Konten/${lastDay.slice(0, 4)}`,
  };
}

/** Where these go, whoever sent them. */
const FIXED_FOLDERS: Partial<Record<OtherKind, string>> = {
  tax_certificate: "Steuern",
  // For all properties, as Pica doesn't know them yet and files don't move again.
  property: "Immobilien",
  rental_contract: "Immobilien",
};

/** Where documents go that no bank sent. The rest gets a folder per sender. */
const OWN_FOLDERS: Partial<Record<OtherKind, string>> = {
  salary_slip: "Lohn",
  invoice: "Rechnungen",
  state_pension: "Vorsorge",
};

export interface OtherDocument {
  kind: OtherKind;
  title: string;
  sender: string;
  isBank: boolean;
  day: string;
}

/** A document that is only filed. `account` if it belongs to one Pica has; `fileName` for its extension. */
export function otherFiling(
  document: OtherDocument,
  account: { bank: string; fileLabel: string } | null,
  fileName: string,
): Filing {
  const { kind, title, sender, isBank, day } = document;
  const year = day.slice(0, 4);
  const extension = /\.[a-z0-9]{1,5}$/i.exec(fileName)?.[0].toLowerCase() ?? "";
  const folder = () => {
    const fixed = FIXED_FOLDERS[kind];
    if (fixed) {
      return `${fixed}/${year}`;
    }
    if (account) {
      return `Banken/${account.bank}/${account.fileLabel}/Dokumente/${year}`;
    }
    if (isBank) {
      return `Banken/${sender}/Dokumente/${year}`;
    }
    return `${OWN_FOLDERS[kind] ?? `Dokumente/${sender}`}/${year}`;
  };
  return { name: `${day} ${sender} ${title}${extension}`, folder: folder() };
}

/** Whether a name is another with " (2)" or so, because that one was taken. */
export function isNumbered(name: string, original: string): boolean {
  const dot = original.lastIndexOf(".");
  const [stem, extension] = dot === -1 ? [original, ""] : [original.slice(0, dot), original.slice(dot)];
  return (
    name.startsWith(`${stem} (`) &&
    name.endsWith(`)${extension}`) &&
    /^\d+$/.test(name.slice(stem.length + 2, name.length - extension.length - 1))
  );
}
