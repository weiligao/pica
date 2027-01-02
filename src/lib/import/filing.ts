import type { AccountType } from "@/lib/accounts";
import type { OtherKind, StatementKind } from "./document";
import { isCalendarPeriod, type Period } from "./periods";

/** Where a file goes in the family's storage, relative to its folder for finances. Names there are always English. */
export interface Filing {
  name: string;
  folder: string;
}

export const INBOX = "Inbox";
/** Next to the inbox, not in it: Claude reads everything in the inbox. */
export const PENDING_FOLDER = "Pending";
export const DUPLICATES_FOLDER = "Duplicates";

/** Apart from `src/lib/i18n/`: changing one here leaves the folders of accounts that are already there as they are. */
const ACCOUNT_LABELS: Record<AccountType, string> = {
  everyday: "Checking account",
  savings: "Savings account",
  time_deposit: "Time deposit",
  card: "Credit card",
  securities: "Securities account",
  pension: "Pension account",
  pension_fund: "Pension fund",
  life_insurance: "Life insurance",
  mortgage: "Mortgage",
  loan: "Loan",
  other: "Account",
};

/** What an account's folder and files are called for good, whatever it is called in Pica later. */
export const fileLabel = (type: AccountType, digits: string, currency: string) =>
  [ACCOUNT_LABELS[type], digits, currency].filter(Boolean).join(" ");

/** From the label, which never changes, unlike the account's type. */
function statementName(kind: StatementKind, label: string): string {
  if (kind === "value") {
    return label.startsWith(ACCOUNT_LABELS.life_insurance) ? "Insurance statement" : "Pension certificate";
  }
  if (kind === "loan") {
    return "Interest statement";
  }
  return kind === "holdings" ? "Portfolio statement" : "Account statement";
}

type Days = Pick<Period, "firstDay" | "lastDay"> & { kind: StatementKind };

const fromDay = (statement: Days) =>
  statement.kind !== "movements" || isCalendarPeriod(statement) ? "" : ` from ${statement.firstDay}`;

/**
 * `bank` only has characters a folder may have (`statementReading`). The last day says enough about a month, quarter or
 * year, or about a single day; any other period also gets its first day.
 */
export function statementFiling(bank: string, label: string, statement: Days): Filing {
  const { kind, lastDay } = statement;
  return {
    name: `${lastDay} ${bank} ${label} ${statementName(kind, label)}${fromDay(statement)}.pdf`,
    folder: `Banks/${bank}/${label}/${lastDay.slice(0, 4)}`,
  };
}

/** A document with statements of several accounts, next to none of them. It is named by the first label. */
export function sharedFiling(bank: string, labels: string[], statement: Days): Filing {
  const { kind, lastDay } = statement;
  const [label = ""] = [...labels].sort();
  return {
    name: `${lastDay} ${bank} ${label} and others ${statementName(kind, label)}${fromDay(statement)}.pdf`,
    folder: `Banks/${bank}/Several accounts/${lastDay.slice(0, 4)}`,
  };
}

/** Where these go, whoever sent them. */
const FIXED_FOLDERS: Partial<Record<OtherKind, string>> = {
  tax_certificate: "Taxes",
  tax_assessment: "Taxes",
  // For all properties, as Pica doesn't know them yet and files don't move again.
  property: "Properties",
  rental_contract: "Properties",
};

/** Where documents go that no bank sent. The rest gets a folder per sender. */
const OWN_FOLDERS: Partial<Record<OtherKind, string>> = {
  salary_slip: "Salary",
  invoice: "Invoices",
  state_pension: "Pensions",
};

/** Where all of these are, with their subfolders, apart from the "Documents" folders of banks and accounts. */
export const OTHER_FOLDERS = [
  ...new Set([...Object.values(FIXED_FOLDERS), ...Object.values(OWN_FOLDERS), "Documents"]),
];

export interface OtherDocument {
  kind: OtherKind;
  title: string;
  sender: string;
  isBank: boolean;
  day: string;
  /** Of the account it is about. Left out in a dry run's documents from before. */
  lastDigits?: string | null;
}

/** A document that is only filed. `account` if it belongs to one Pica has; `fileName` for its extension. */
export function otherFiling(
  document: OtherDocument,
  account: { bank: string; fileLabel: string } | null,
  fileName: string,
): Filing {
  const { kind, title, sender, isBank, day, lastDigits } = document;
  const year = day.slice(0, 4);
  const extension = /\.[a-z0-9]{1,5}$/i.exec(fileName)?.[0].toLowerCase() ?? "";
  const folder = () => {
    const fixed = FIXED_FOLDERS[kind];
    if (fixed) {
      return `${fixed}/${year}`;
    }
    if (account) {
      return `Banks/${account.bank}/${account.fileLabel}/Documents/${year}`;
    }
    if (isBank) {
      return `Banks/${sender}/Documents/${year}`;
    }
    return `${OWN_FOLDERS[kind] ?? `Documents/${sender}`}/${year}`;
  };
  // In the account's own folder, they would say nothing new.
  const digits = lastDigits && (!account || FIXED_FOLDERS[kind]) ? ` ${lastDigits}` : "";
  return { name: `${day} ${sender} ${title}${digits}${extension}`, folder: folder() };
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
