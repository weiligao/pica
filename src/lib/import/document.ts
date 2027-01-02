/**
 * `duplicate`: the same file, or a statement for a period Pica already has. `pending`: a person has to do something.
 * `undone`: somebody took its figures back. `closed`: it was pending, and somebody is done with it. If a file is back in
 * the inbox, the last three are read again.
 */
export type DocumentStatus = "filed" | "duplicate" | "pending" | "undone" | "closed";

/** Documents that are only filed, without reading a figure. Keys; an account statement has none. */
export const OTHER_KINDS = [
  "terms",
  "fees",
  "cost_information",
  "trade",
  "dividend",
  "property",
  "rental_contract",
  "contract",
  "insurance_policy",
  "tax_certificate",
  "tax_assessment",
  "salary_slip",
  "invoice",
  "reimbursement",
  "letter",
  /** What a state promises to pay. It has no capital, so it is no account. */
  "state_pension",
] as const;
export type OtherKind = (typeof OTHER_KINDS)[number];

/**
 * What a statement proves. `movements`: two balances and everything in between. `holdings`: what an account held on one
 * day, such as a depot. `value`: only what it was worth on a day, such as a pension fund. `loan`: what was owed on a day,
 * and its interest. It says nothing about the account's type: a Säule 3a can have the first three.
 */
export type StatementKind = "movements" | "holdings" | "value" | "loan";

/** `moved`: Claude confirmed name and folder. `renamed`: somebody gave the file another name in OneDrive. */
export type ImportEvent = DocumentStatus | "moved" | "renamed";

/** Why Claude sets a file aside. */
export const CLAUDES_REASONS = [
  "unreadable",
  "locked",
  "scan",
  "does_not_add_up",
  "not_a_pdf",
  "not_a_statement",
  "several_accounts",
] as const;

/** Why a document waits for a person. The last ones only Pica can tell. */
export type PendingReason =
  | (typeof CLAUDES_REASONS)[number]
  /** The file says something else about a period than the statements Pica has. */
  | "same_period_differs"
  | "overlaps"
  | "does_not_continue"
  /** Several accounts fit. */
  | "unclear_account"
  /** A purchase, payout or fee for a depot without any statement yet. */
  | "unknown_depot";

/**
 * What stood out in a document that was imported anyway. `gap_before`: its balance doesn't follow from an earlier
 * statement. `unproven`: the document doesn't show all that the reading depends on. `converted`: it prints no exchange
 * rate for a position, and its value only fits roughly. `unusual`: an account's value changed a lot, or nothing is left.
 * `unexpected_debt`: a loan is more or less than the document before led to expect.
 */
export type FlagKind =
  "new_account" | "new_number" | "gap_before" | "unproven" | "converted" | "unusual" | "unexpected_debt";

/** What somebody answered: to a new account, whether they chose its holder; to a new number, whose it is. */
export type FlagAnswer =
  "holder_chosen" | "holder_open" | "same_account" | "other_account" | "figures_right" | "figures_wrong";
