/** `duplicate`: the same file, or a statement for a period Pica already has. `pending`: a person has to do something. */
export type DocumentStatus = "filed" | "duplicate" | "pending";

/** `undone`: somebody took its statements back. */
export type ImportEvent = DocumentStatus | "undone";
