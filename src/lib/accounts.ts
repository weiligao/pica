/** What kind of account it is. Keys, never shown: the names are in `src/lib/i18n/`. */
export const ACCOUNT_TYPES = [
  "everyday",
  "savings",
  "time_deposit",
  "card",
  "securities",
  /** In the family's own hands, such as a Säule 3a. */
  "pension",
  /** From work. */
  "pension_fund",
  "life_insurance",
  "mortgage",
  "loan",
  /** What the import can't place. */
  "other",
] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

/** Borrowed money, for which the account only keeps what is still owed. */
export const isLoan = (type: AccountType) => type === "mortgage" || type === "loan";

/** Whether an account counts in totals. Not a mortgage: without what the home is worth, they would be far too low. */
export const countsInTotal = ({ type }: { type: AccountType }) => type !== "mortgage";

/** What people can change about an account. `holder` is the ID of a user, or null while it is open. */
export interface AccountDetails {
  name: string | null;
  type: AccountType;
  holder: string | null;
}

export const MAX_NAME_LENGTH = 60;
