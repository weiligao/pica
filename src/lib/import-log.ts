/** What the log knows about each document Claude brought. */
import type {
  DocumentStatus,
  FlagAnswer,
  FlagKind,
  ImportEvent,
  OtherKind,
  PendingReason,
  StatementKind,
} from "./import/document";

/** Those that bring a document further on their own. The others are people's, or only say where the file is. */
export type OwnEvent = Extract<ImportEvent, "filed" | "duplicate" | "pending" | "renamed">;

export interface Question {
  kind: FlagKind;
  /** Null for an older one, whose document has only one account. */
  accountId: string | null;
  /** Null while it is open. */
  answer: FlagAnswer | null;
  /** Who answered. Null if that was before the change history existed. */
  userId: string | null;
}

/** What a document brought for an account. */
export interface ImportPart {
  accountId: string;
  /** Null for trades, which are on the account's page. */
  statementId: string | null;
  kind: StatementKind | "trades";
  /** Its payments, positions or trades. */
  count: number;
  /** Payments whose category is still the one Claude chose. */
  categories: number;
  /** Positions whose type is still the one Claude chose. */
  classes: number;
}

export interface ImportEntry {
  id: number;
  at: Date;
  event: OwnEvent;
  document: { id: string; name: string; status: DocumentStatus; reason: PendingReason | null; kind: OtherKind | null };
  /** Whether the document wasn't brought again later. */
  isLatest: boolean;
  /** Empty for a document without figures, and once they were taken back. */
  parts: ImportPart[];
  questions: Question[];
}

/** In the order to show them: what somebody has to do comes first. */
const IMPORT_STATES = [
  "pending",
  "open",
  "confirmed",
  "proven",
  "filed",
  "duplicate",
  "renamed",
  "undone",
  "closed",
  "earlier",
] as const;
export type ImportState = (typeof IMPORT_STATES)[number];

export function stateOf({ event, document, isLatest, parts, questions }: ImportEntry): ImportState {
  if (event === "duplicate" || event === "renamed") {
    return event;
  }
  if (!isLatest) {
    return "earlier";
  }
  if (document.status !== "filed") {
    return document.status;
  }
  if (questions.some(({ answer }) => answer === null)) {
    return "open";
  }
  if (questions.length > 0) {
    return "confirmed";
  }
  return parts.length > 0 ? "proven" : "filed";
}

const NEEDS_SOMEBODY = new Set<ImportState>(["pending", "open"]);

/** By state, and how many have each. Those that need somebody are apart. */
export function summaryOf(entries: ImportEntry[]) {
  const byState = Map.groupBy(entries, stateOf);
  const inOrder = IMPORT_STATES.flatMap((state) => {
    const some = byState.get(state);
    return some ? [{ state, entries: some }] : [];
  });
  return {
    counts: inOrder.map(({ state, entries: some }) => ({ state, count: some.length })),
    urgent: inOrder.flatMap(({ state, entries: some }) => (NEEDS_SOMEBODY.has(state) ? some : [])),
    others: inOrder.flatMap(({ state, entries: some }) => (NEEDS_SOMEBODY.has(state) ? [] : some)),
  };
}
