import type { Messages } from "@/lib/i18n";
import type { DocumentStatus, OtherKind } from "@/lib/import/document";

/** What a document is, as a key. One that waits, and isn't filed yet, can be anything. */
export const documentKind = ({ kind, status }: { kind: OtherKind | null; status: DocumentStatus }) =>
  kind ?? (status === "pending" || status === "closed" ? "unknown" : "statement");

export const documentKindName = (document: Parameters<typeof documentKind>[0], m: Messages) =>
  m.documentKinds[documentKind(document)];
