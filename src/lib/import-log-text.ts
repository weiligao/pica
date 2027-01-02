/** What the log says about a document, in somebody's language: what Pica proved, Claude assumed and somebody confirmed. */
import { accountTitle } from "./account-text";
import { fill, type Messages } from "./i18n";
import type { FlagKind } from "./import/document";
import { stateOf, type ImportEntry, type ImportPart } from "./import-log";

/** With one of these, the figures alone didn't prove it. */
const DOUBTS = new Set<FlagKind>(["unproven", "converted"]);

interface Line {
  text: string;
  path?: string;
}

interface Names {
  users: Map<string, { name: string }>;
  accounts: Map<string, Parameters<typeof accountTitle>[0]>;
}

/** What there is to say about a document, each in a line. */
export function importLines(entry: ImportEntry, names: Names, m: Messages): Line[] {
  const { parts, questions, document } = entry;
  const texts = m.log;
  const state = stateOf(entry);
  if (state === "filed" && document.kind) {
    return [{ text: fill(texts.assumed.kind, { kind: m.documentKinds[document.kind] }) }];
  }
  if (!["open", "confirmed", "proven"].includes(state)) {
    return [];
  }
  const ofPart = (part: ImportPart): Line[] => {
    const own = questions.filter(({ accountId }) => accountId === null || accountId === part.accountId);
    const isProven = !own.some(({ kind }) => DOUBTS.has(kind));
    const count = (text: string, some: number) => fill(text, { count: String(some) });
    const path = `/accounts/${part.accountId}${part.statementId ? `/${part.statementId}` : ""}`;
    const proven = () => {
      // Nothing else in a document proves a value.
      if (!isProven || part.kind === "value") {
        return [];
      }
      const isEmpty = part.kind === "movements" && part.count === 0;
      return [{ text: isEmpty ? texts.provenWithoutPayments : count(texts.proven[part.kind], part.count) }];
    };
    return [
      ...proven(),
      ...(part.categories > 0 ? [{ text: count(texts.assumed.categories, part.categories), path }] : []),
      ...(part.classes > 0 ? [{ text: count(texts.assumed.classes, part.classes), path }] : []),
      ...own.map(({ kind, answer, userId }) => {
        const question = texts.questions[kind];
        if (answer === null) {
          return { text: fill(texts.open, { question }), path: "/check" };
        }
        const given = { question, answer: m.changes.answers[answer] };
        const name = userId === null ? null : (names.users.get(userId)?.name ?? m.changes.formerMember);
        return { text: name === null ? fill(texts.answered, given) : fill(texts.answeredBy, { ...given, name }) };
      }),
    ];
  };
  if (parts.length < 2) {
    return parts.flatMap(ofPart);
  }
  return parts.flatMap((part) => {
    const account = names.accounts.get(part.accountId);
    return [
      { text: account ? accountTitle(account, m) : m.changes.gone, path: `/accounts/${part.accountId}` },
      ...ofPart(part),
    ];
  });
}
