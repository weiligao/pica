"use client";

import Link from "next/link";
import { accountDigits } from "@/lib/account-text";
import type { AccountType } from "@/lib/accounts";
import { likelyHolder } from "@/lib/family";
import { fill, formatAmount, formatDay, formatPeriod, type Messages } from "@/lib/i18n";
import type { FlagKind, StatementKind } from "@/lib/import/document";
import type { QuestionGroup } from "@/lib/questions";
import { LikelyAccounts } from "./LikelyAccounts";
import { Notice } from "./Notice";
import { OneDriveLink } from "./OneDriveLink";
import { QuestionList } from "./QuestionList";
import { primaryButton, secondaryButton, textLink } from "./styles";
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
  /** The last digits of each number Pica didn't know, if it kept them. */
  newDigits: string[];
  /** Statements that came with the same new number since. */
  others: { firstDay: string; lastDay: string }[];
}

/** What is asked depends on the document, too, if nothing in it proves the figures. */
function textOf({ kind, statementKind }: Question, { check: texts }: Messages): string {
  const unproven = { movements: texts.questions.unproven, holdings: texts.questions.unproven };
  return kind === "unproven"
    ? { ...unproven, value: texts.valueOnly, loan: texts.loanOnly }[statementKind]
    : texts.questions[kind];
}

/** What stood out in imports, by topic, each with its possible answers, the recommended one first. */
export function Questions({
  groups,
  members,
  hasOthers,
  messages: m,
}: {
  groups: QuestionGroup<Question>[];
  members: { id: string; name: string }[];
  /** Whether there are questions of another sort below. */
  hasOthers: boolean;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const texts = m.check;

  const answers = ({ id, kind, printedName, document, others }: Question) => {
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
        { label: texts.sameAccount, isBest: true, give: () => answer({ isSameAccount: true }, texts.sameSaved) },
        {
          label: texts.otherAccount,
          isBest: false,
          give: () => answer({ isSameAccount: false }, otherSaved),
        },
      ];
    }
    if (kind !== "new_account") {
      return [
        { label: texts.figuresRight, isBest: false, give: () => answer({ isRight: true }, texts.figuresRightSaved) },
        {
          label: texts.figuresWrong,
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
      for (const id of ids) {
        await send("PATCH", `/api/flags/${id}`, { holder });
      }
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
          {(question) => (
            <>
              <p className="break-words">
                {fill(textOf(question, m), {
                  period: formatPeriod(question, m),
                  day: formatDay(question.lastDay, m),
                  balance: `${question.account.currency} ${formatAmount(question.closing, m)}`,
                  name: question.document.name,
                })}
                {question.kind === "new_account" &&
                  question.printedName &&
                  ` ${fill(m.accounts.printedName, { name: question.printedName })}`}
              </p>
              {question.newDigits.length > 0 && (
                <p>
                  {fill(texts.newDigits, {
                    digits: question.newDigits.map((lastDigits) => accountDigits({ lastDigits })).join(", "),
                  })}
                </p>
              )}
              <p className="flex flex-wrap items-center gap-x-4">
                <Link
                  href={`/accounts/${question.account.id}/${question.statementId}`}
                  prefetch={false}
                  aria-describedby={`question-${question.id}`}
                  className={`${textLink} inline-flex min-h-6 items-center`}
                >
                  {texts.toStatement}
                </Link>
                <OneDriveLink fileId={question.document.onedriveId} messages={m} />
              </p>
              <div role="group" aria-labelledby={`question-${question.id}`} className="flex flex-wrap gap-3">
                {answers(question).map(({ label, isBest, give }) => (
                  <button
                    key={label}
                    type="button"
                    className={isBest ? primaryButton : secondaryButton}
                    disabled={isBusy}
                    onClick={give}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </>
          )}
        </QuestionList>
      ))}
      <Notice {...outcome} />
    </>
  );
}
