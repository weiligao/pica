/** What kind of account it is. A key, never shown: the names are in `src/lib/i18n/`. */
export type AccountType =
  | "everyday"
  | "savings"
  | "time_deposit"
  | "card"
  | "securities"
  | "pension"
  | "mortgage"
  | "loan"
  /** What the import can't place. */
  | "other";

/** `shared`: the whole group sees it. `private`: only the user it came from and its holders. */
export type Visibility = "shared" | "private";
