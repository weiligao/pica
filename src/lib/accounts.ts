/** What kind of account it is. Keys, never shown: the names are in `src/lib/i18n/`. */
export const ACCOUNT_TYPES = [
  "everyday",
  "savings",
  "time_deposit",
  "card",
  "securities",
  "pension",
  "mortgage",
  "loan",
  /** What the import can't place. */
  "other",
] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

/** `shared`: the whole group sees it. `private`: only who manages it, the user it came from. */
export const VISIBILITIES = ["shared", "private"] as const;
export type Visibility = (typeof VISIBILITIES)[number];

/** What people can change about an account. `holders` are IDs of `people`. */
export interface AccountDetails {
  name: string | null;
  type: AccountType;
  visibility: Visibility;
  holders: string[];
}

export const MAX_NAME_LENGTH = 60;
