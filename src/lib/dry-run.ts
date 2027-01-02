import type { FlagKind, OtherKind, PendingReason, StatementKind } from "./import/document";

interface File {
  problems: string[];
  isKnown: boolean;
  outcome:
    | { kind: "statement"; statement: { kind: StatementKind; type: string }; count: number; more?: unknown[] }
    | { kind: "trades"; count: number }
    | { kind: "other"; document: { kind: OtherKind } }
    | { kind: "aside" }
    | null;
  judged: { status: string; questions: FlagKind[]; reason: PendingReason | null } | null;
}

/** Whether a file shows something Pica can't do yet, or got wrong at first. */
const needsWork = ({ problems, isKnown, outcome, judged }: File) =>
  problems.length > 0 ||
  (outcome !== null &&
    !isKnown &&
    (judged === null ||
      judged.status === "pending" ||
      // What fits no other kind.
      (outcome.kind === "other" && outcome.document.kind === "letter")));

/** Of a dry run's files, in this order: what Pica has to learn, what it can import, and what Claude hasn't handed in. */
export function sortFiles<T extends File>(files: T[]) {
  const handedIn = files.filter(({ outcome, isKnown, problems }) => outcome ?? (isKnown || problems.length > 0));
  return {
    difficult: handedIn.filter(needsWork),
    fine: handedIn.filter((file) => !needsWork(file)),
    open: files.filter((file) => !handedIn.includes(file)),
  };
}

function whatItIs(outcome: File["outcome"]): string {
  switch (outcome?.kind) {
    case "statement":
      return [
        `${outcome.statement.kind}, ${outcome.statement.type}, ${outcome.count} entries`,
        ...(outcome.more?.length ? [`${outcome.more.length + 1} accounts`] : []),
      ].join(", ");
    case "trades":
      return `trades, ${outcome.count} entries`;
    case "other":
      return outcome.document.kind;
    case "aside":
      return "set aside";
    case undefined:
      return "original not received";
  }
}

function summaryOf({ problems, isKnown, outcome, judged }: File): string {
  const result = isKnown ? "known" : (judged?.status ?? (outcome ? "failed" : "open"));
  return [
    `${whatItIs(outcome)}: ${result}`,
    ...(judged?.reason ? [`reason ${judged.reason}`] : []),
    ...(judged?.questions.length ? [`questions ${judged.questions.join(", ")}`] : []),
    ...(problems.length > 0 ? [`read again: ${problems.join(" ")}`] : []),
  ].join("; ");
}

/**
 * The report for whoever works on Pica's code, in English like it: only kinds, reasons and counts, so no name, amount,
 * date or file name. The problems are Pica's own sentences.
 */
export const anonymousSummary = (files: File[]) => files.map((file, i) => `${i + 1}. ${summaryOf(file)}`).join("\n");
