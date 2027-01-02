"use client";

import Link from "next/link";
import { accountDigits, accountLine, accountName } from "@/lib/account-text";
import type { AccountType } from "@/lib/accounts";
import { likelyHolder } from "@/lib/family";
import { fill, formatDay, formatPeriod, type Messages } from "@/lib/i18n";
import type { FlagKind, StatementKind } from "@/lib/import/document";
import type { QuestionGroup } from "@/lib/questions";
import { Amount } from "./Amount";
import { Answers, type Answer } from "./Answers";
import { Explained } from "./Explained";
import { LikelyAccounts } from "./LikelyAccounts";
import { Notice } from "./Notice";
import { OneDriveLink } from "./OneDriveLink";
import { QuestionList } from "./QuestionList";
import { textLink } from "./styles";
import { send, useAction } from "./useAction";

interface Question {
  id: string;
  kind: FlagKind;
  account: { id: string; bank: string; type: AccountType; lastDigits: string; currency: string; name: string | null };
  statementKind: StatementKind;
  firstDay: string;
  lastDay: string;
  closing: string;
  printedName: string | null;
  statementId: string;
  document: { onedriveId: string; name: string; folder: string };
  /** What the account had by the statements next to this one. */
  before: { lastDay: string; closing: string } | null;
  after: { lastDay: string; closing: string } | null;
  /** The last digits of each number Pica didn't know, if it kept them. */
  newDigits: string[];
  /** Statements that came with the same new number since. */
  others: { firstDay: string; lastDay: string }[];
}

/** With the other questions about figures of the same document. */
type Joined = Question & { also: Question[] };

/** What is asked, and why: that depends on the document, too, if nothing in it proves the figures. */
function textOf({ kind, statementKind }: Question, { check: texts }: Messages) {
  const { titles, reasons } = texts;
  if (kind === "new_account") {
    return { title: titles.new_account, reason: null };
  }
  if (kind === "new_number") {
    return { title: titles.new_number, reason: reasons.new_number };
  }
  const byKind = { movements: titles.balance, holdings: titles.value, value: titles.value, loan: titles.debt };
  const unproven = {
    ...{ movements: reasons.unproven, holdings: reasons.unproven },
    ...{ value: texts.valueOnly, loan: texts.loanOnly },
  };
  return { title: byKind[statementKind], reason: kind === "unproven" ? unproven[statementKind] : reasons[kind] };
}

/** What stood out in imports, by topic, each with its possible answers, the recommended one first. */
export function Questions({
  groups,
  members,
  hasOthers,
  messages: m,
}: {
  groups: QuestionGroup<Joined>[];
  members: { id: string; name: string }[];
  /** Whether there are questions of another sort below. */
  hasOthers: boolean;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const texts = m.check;

  const answers = ({ id, kind, printedName, document, others, also }: Joined): Answer[] => {
    const answer = (body: object, text: string) =>
      act(async () => {
        await send("PATCH", `/api/flags/${id}`, body);
        return { text };
      });
    if (kind === "new_number") {
      const periods = others.map((other) => formatPeriod(other, m)).join(", ");
      const otherSaved = [
        fill(texts.otherSaved, document),
        ...(periods ? [fill(texts.otherSavedToo, { periods })] : []),
      ].join(" ");
      return [
        {
          label: texts.sameAccount,
          what: texts.whatSame,
          isBest: true,
          give: () => answer({ isSameAccount: true }, texts.sameSaved),
        },
        {
          label: texts.otherAccount,
          what: texts.whatOther,
          isBest: false,
          give: () => answer({ isSameAccount: false }, otherSaved),
        },
      ];
    }
    if (kind !== "new_account") {
      return [
        {
          label: texts.figuresRight,
          what: texts.whatRight,
          isBest: false,
          give: () =>
            act(async () => {
              await send("PATCH", "/api/flags", { ids: [id, ...also.map((other) => other.id)], isRight: true });
              return { text: texts.figuresRightSaved };
            }),
        },
        {
          label: texts.figuresWrong,
          what: texts.whatWrong,
          isBest: false,
          give: () => answer({ isRight: false }, fill(texts.figuresWrongSaved, document)),
        },
      ];
    }
    const likely = likelyHolder(printedName, members);
    return [
      ...members
        .map(({ id: holder, name }) => ({
          label: holder === likely ? fill(texts.recommended, { name }) : name,
          isBest: holder === likely,
          give: () => answer({ holder }, texts.holderSaved),
        }))
        .sort((a, b) => Number(b.isBest) - Number(a.isBest)),
      { label: texts.leaveOpen, isBest: false, give: () => answer({ holder: null }, texts.holderSaved) },
    ];
  };

  const confirm = (holder: string, ids: string[]) =>
    act(async () => {
      await send("PATCH", "/api/flags", { ids, holder });
      return { text: texts.holderSaved };
    });

  return (
    <>
      {groups.length === 0 && !hasOthers && <p className="text-sm text-rock-600">{texts.questionsEmpty}</p>}
      {groups.map(({ topic, likely, people }) => (
        <QuestionList
          key={topic}
          topic={topic}
          likely={likely.map(({ holder, questions }) => ({
            holder,
            questions,
            together: (
              <LikelyAccounts
                name={holder.name}
                questions={questions}
                answers={(question) => answers(question).filter(({ isBest }) => !isBest)}
                isBusy={isBusy}
                onConfirm={(ids) => confirm(holder.id, ids)}
                messages={m}
              />
            ),
          }))}
          people={people}
          messages={m}
        >
          {(question) => <Asked question={question} answers={answers(question)} isBusy={isBusy} messages={m} />}
        </QuestionList>
      ))}
      <Notice {...outcome} />
    </>
  );
}

/** One question: what is asked, what to compare, and the answers. */
function Asked({
  question,
  answers,
  isBusy,
  messages: m,
}: {
  question: Joined;
  answers: Answer[];
  isBusy: boolean;
  messages: Messages;
}) {
  const texts = m.check;
  const { id, kind, account, printedName, newDigits } = question;
  const isFigure = kind !== "new_account" && kind !== "new_number";
  const all = [question, ...question.also];
  const byAccount = [...Map.groupBy(all, (one) => one.account.id).values()].flatMap(([first]) => first ?? []);
  const { title, reason } = textOf(question, m);
  const reasons = new Set(
    all.flatMap((one) => {
      const why = textOf(one, m).reason;
      return why
        ? [fill(why, { period: formatPeriod(one, m), day: formatDay(one.lastDay, m), name: one.document.name })]
        : [];
    }),
  );
  return (
    <>
      <div id={reason ? undefined : `asked-${id}`} className="font-medium break-words text-rock-900">
        {reason ? (
          <Explained
            title={byAccount.length > 1 ? texts.titles.trades : title}
            titleId={`asked-${id}`}
            closeLabel={m.common.close}
          >
            {[...reasons].map((why) => (
              <p key={why}>{why}</p>
            ))}
            {isFigure && <p>{texts.compare}</p>}
          </Explained>
        ) : (
          title
        )}
      </div>
      {byAccount.map((one) => (
        <div key={one.account.id} className="space-y-1">
          {byAccount.length > 1 && (
            <p className="break-words">
              {accountName(one.account, m)} · {accountLine(one.account, m)}
            </p>
          )}
          <Balances question={one} isCompared={isFigure} messages={m} />
        </div>
      ))}
      {kind === "new_account" && printedName && (
        <p className="break-words">{fill(m.accounts.printedName, { name: printedName })}</p>
      )}
      {newDigits.length > 0 && (
        <p>
          {fill(texts.newDigits, { digits: newDigits.map((lastDigits) => accountDigits({ lastDigits })).join(", ") })}
        </p>
      )}
      <p className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <OneDriveLink fileId={question.document.onedriveId} messages={m} isButton />
        <Link
          href={`/accounts/${account.id}/${question.statementId}`}
          prefetch={false}
          aria-describedby={`question-${id}`}
          className={`${textLink} inline-flex min-h-6 items-center`}
        >
          {texts.toStatement}
        </Link>
      </p>
      <Answers id={id} answers={answers} isBusy={isBusy} />
      {kind === "new_account" && <p className="text-rock-600">{texts.whatOwner}</p>}
    </>
  );
}

/** The balance that is asked about, and those next to it if they help. */
function Balances({
  question: { account, before, after, lastDay, closing },
  isCompared,
  messages: m,
}: {
  question: Question;
  isCompared: boolean;
  messages: Messages;
}) {
  const texts = m.check;
  const rows = [
    ...(isCompared && before ? [{ ...before, label: texts.before, isAsked: false }] : []),
    { lastDay, closing, label: texts.now, isAsked: true },
    ...(isCompared && after ? [{ ...after, label: texts.after, isAsked: false }] : []),
  ];
  return (
    <dl className="max-w-sm space-y-1">
      {rows.map(({ label, isAsked, ...row }) => (
        <div
          key={label}
          className={`flex flex-wrap justify-between gap-x-4 ${isAsked ? "font-semibold text-rock-900" : "text-rock-600"}`}
        >
          <dt>{fill(label, { day: formatDay(row.lastDay, m) })}</dt>
          <dd className="ml-auto">
            <Amount amount={row.closing} currency={account.currency} messages={m} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
