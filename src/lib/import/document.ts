/** `duplicate`: the same file, or a statement for a period Pica already has. `pending`: a person has to do something. */
export type DocumentStatus = "filed" | "duplicate" | "pending";

/** `moved`: Claude confirmed name and folder. `undone`: somebody took its statements back. */
export type ImportEvent = DocumentStatus | "moved" | "undone";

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
  | "unclear_account";

/** What stood out in a document that was imported anyway. */
export type FlagKind = "new_account" | "new_number";
