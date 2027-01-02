import Link from "next/link";
import { useState } from "react";
import { accountLine, accountName } from "@/lib/account-text";
import type { AccountType } from "@/lib/accounts";
import { fill, formatDay, type Messages } from "@/lib/i18n";
import { Amount } from "./Amount";
import { primaryButton, secondaryButton, textLink } from "./styles";

interface Question {
  id: string;
  account: { id: string; bank: string; type: AccountType; lastDigits: string; currency: string; name: string | null };
  lastDay: string;
  closing: string;
  printedName: string | null;
  statementId: string;
}

/** New accounts that are probably one person's, confirmed with one click. One that isn't ticked is asked by itself. */
export function LikelyAccounts<Q extends Question>({
  name,
  questions,
  answers,
  isBusy,
  onConfirm,
  messages: m,
}: {
  name: string;
  questions: Q[];
  /** For an account that isn't this person's. */
  answers: (question: Q) => { label: string; give: () => void }[];
  isBusy: boolean;
  onConfirm: (ids: string[]) => void;
  messages: Messages;
}) {
  const [left, setLeft] = useState<string[]>([]);
  const texts = m.check;
  const chosen = questions.filter(({ id }) => !left.includes(id)).map(({ id }) => id);
  return (
    <fieldset className="min-w-0 text-sm text-rock-800">
      <legend className="float-left w-full border-b border-rock-200 bg-rock-100 px-4 py-2 break-words">
        <span className="block font-semibold text-rock-900">
          {fill(texts.likely, { count: String(questions.length), name })}
        </span>{" "}
        <span className="block">{texts.likelyHow}</span>
      </legend>
      <ul className="clear-both divide-y divide-rock-200">
        {questions.map((question) => {
          const { id, account, lastDay, closing, printedName, statementId } = question;
          const isChosen = chosen.includes(id);
          return (
            <li key={id} className="space-y-3 px-4 py-3">
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  id={`likely-${id}`}
                  checked={isChosen}
                  disabled={isBusy}
                  onChange={() => setLeft(isChosen ? [...left, id] : left.filter((other) => other !== id))}
                  className="size-6 shrink-0 accent-accent"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-start justify-between gap-x-3">
                    <label
                      id={`likely-name-${id}`}
                      htmlFor={`likely-${id}`}
                      className="min-w-0 cursor-pointer break-words"
                    >
                      <span className="block font-medium text-rock-900">{accountName(account, m)}</span>{" "}
                      <span className="block text-rock-600">{accountLine(account, m)}</span>
                    </label>
                    <p className="ml-auto text-right">
                      <Amount amount={closing} currency={account.currency} messages={m} />
                      <span className="block text-rock-600">{formatDay(lastDay, m)}</span>
                    </p>
                  </div>
                  {printedName && <p className="break-words">{fill(m.accounts.printedName, { name: printedName })}</p>}
                  <Link
                    href={`/accounts/${account.id}/${statementId}`}
                    prefetch={false}
                    aria-describedby={`likely-name-${id}`}
                    className={`${textLink} inline-flex min-h-6 items-center`}
                  >
                    {texts.toStatement}
                  </Link>
                </div>
              </div>
              {!isChosen && (
                <div role="group" aria-label={texts.whose} className="flex flex-wrap items-center gap-3 pl-9">
                  <span>{texts.whose}</span>
                  {answers(question).map(({ label, give }) => (
                    <button key={label} type="button" className={secondaryButton} disabled={isBusy} onClick={give}>
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div className="border-t border-rock-200 p-4">
        <button
          type="button"
          className={primaryButton}
          disabled={isBusy || chosen.length === 0}
          onClick={() => onConfirm(chosen)}
        >
          {fill(texts.confirmChosen, { count: String(chosen.length) })}
        </button>
      </div>
    </fieldset>
  );
}
