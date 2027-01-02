import { byHolder, likelyHolder } from "@/lib/family";
import type { FlagKind } from "@/lib/import/document";

/** What questions are about, the most important first: what may make a balance wrong, before what is only missing. */
const TOPICS = ["unusual", "numbers", "unproven", "owners"] as const;

/** Those about purchases and sales come last: they change no balance. */
export type Topic = (typeof TOPICS)[number] | "trades";

const TOPIC_OF: Record<FlagKind, (typeof TOPICS)[number]> = {
  unusual: "unusual",
  unexpected_debt: "unusual",
  new_number: "numbers",
  unproven: "unproven",
  gap_before: "unproven",
  converted: "unproven",
  new_account: "owners",
};

/** Those that ask whether figures are right. A "no" takes the whole document back. */
const isAboutFigures = (kind: FlagKind) => kind !== "new_account" && kind !== "new_number";

/** One question for each document about figures, with the others about the same one in `also`. Their order stays. */
export function joined<Question extends { kind: FlagKind; document: { id: string } }>(
  questions: Question[],
): (Question & { also: Question[] })[] {
  const byDocument = Map.groupBy(
    questions.filter(({ kind }) => isAboutFigures(kind)),
    ({ document }) => document.id,
  );
  const rank = ({ kind }: Question) => TOPICS.indexOf(TOPIC_OF[kind]);
  return questions.flatMap((question) => {
    if (!isAboutFigures(question.kind)) {
      return [{ ...question, also: [] }];
    }
    const [first, ...also] = (byDocument.get(question.document.id) ?? []).toSorted((a, b) => rank(a) - rank(b));
    return question === first ? [{ ...first, also }] : [];
  });
}

interface Holder {
  id: string;
  name: string;
}

interface AboutAccount {
  account: { id: string };
}

interface AboutBalance extends AboutAccount {
  kind: FlagKind;
  lastDay: string;
}

/**
 * The accounts whose latest balance counts although a question about it is open. Whose an account is changes no total, and
 * a question about an earlier statement not the latest balance. A new number may mean that it is another account's.
 */
export const unconfirmed = <Account extends { id: string; balanceDay: string | null }>(
  accounts: Account[],
  questions: (AboutBalance & { also: AboutBalance[] })[],
): Account[] =>
  accounts.filter(({ id, balanceDay }) =>
    // One file can have several accounts, whose questions are joined.
    questions
      .flatMap(({ also, ...first }) => [first, ...also])
      .some(
        ({ account, kind, lastDay }) =>
          account.id === id && kind !== "new_account" && (kind === "new_number" || lastDay === balanceDay),
      ),
  );

export interface OfPerson<Question> {
  /** Null for accounts whose holder is open, undefined where that is the question. */
  holder?: Holder | null;
  questions: Question[];
}

export interface QuestionGroup<Question> {
  topic: Topic;
  /** New accounts that are probably the same person's, to confirm at once: an owner is easy to change later. */
  likely: { holder: Holder; questions: Question[] }[];
  people: OfPerson<Question>[];
}

/** By whose account it is, in the order of `byHolder`. */
export function byPerson<Question extends AboutAccount>(
  questions: Question[],
  accounts: { id: string; holder: Holder | null }[],
  self: string,
): OfPerson<Question>[] {
  const holders = new Map(accounts.map(({ id, holder }) => [id, holder]));
  return grouped(questions, ({ account }) => holders.get(account.id) ?? null, self);
}

const grouped = <Question>(questions: Question[], holderOf: (question: Question) => Holder | null, self: string) =>
  byHolder(
    questions.map((question) => ({ question, holder: holderOf(question) })),
    self,
  ).map(({ holder, accounts }) => ({ holder, questions: accounts.map(({ question }) => question) }));

/** The open questions by topic, then by person. Otherwise they stay in their order. */
export function questionGroups<Question extends AboutAccount & { kind: FlagKind; printedName: string | null }>(
  questions: Question[],
  accounts: { id: string; holder: Holder | null }[],
  members: Holder[],
  self: string,
): QuestionGroup<Question>[] {
  return TOPICS.flatMap((topic): QuestionGroup<Question>[] => {
    const about = questions.filter(({ kind }) => TOPIC_OF[kind] === topic);
    if (about.length === 0) {
      return [];
    }
    if (topic !== "owners") {
      return [{ topic, likely: [], people: byPerson(about, accounts, self) }];
    }
    const likelyOf = ({ printedName }: Question) => {
      const id = likelyHolder(printedName, members);
      return members.find((member) => member.id === id) ?? null;
    };
    const all = grouped(about, likelyOf, self);
    const likely = all.flatMap(({ holder, questions: its }) =>
      holder && its.length > 1 ? [{ holder, questions: its }] : [],
    );
    const rest = all.filter(({ holder, questions: its }) => !holder || its.length === 1);
    return [
      { topic, likely, people: rest.length > 0 ? [{ questions: rest.flatMap((person) => person.questions) }] : [] },
    ];
  });
}
