"use client";

import { accountLine, accountName } from "@/lib/account-text";
import type { AccountType } from "@/lib/accounts";
import { fill, type Messages } from "@/lib/i18n";
import { Notice } from "./Notice";
import { OneDriveLink } from "./OneDriveLink";
import { list, secondaryButton } from "./styles";
import { TradeLine, type TradeShown } from "./TradeLine";
import { send, useAction } from "./useAction";

/** Whether the purchases, sales, payouts and fees of a document are right that it doesn't prove. */
export function TradeQuestions({
  questions,
  messages: m,
}: {
  questions: {
    id: string;
    account: { id: string; bank: string; type: AccountType; lastDigits: string; currency: string; name: string | null };
    document: { onedriveId: string; name: string; folder: string };
    trades: TradeShown[];
  }[];
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const texts = m.check;
  const answer = (id: string, isRight: boolean, text: string) =>
    act(async () => {
      await send("PATCH", `/api/flags/${id}`, { isRight });
      return { text };
    });
  return (
    <>
      {questions.length > 0 && (
        <ul className={list}>
          {questions.map(({ id, account, document, trades }) => (
            <li key={id} className="space-y-3 p-4 text-sm text-rock-800">
              <div>
                <h3 id={`question-${id}`} className="font-medium break-words text-rock-900">
                  {accountName(account, m)}
                </h3>
                <p className="break-words text-rock-600">{accountLine(account, m)}</p>
              </div>
              <p className="break-words">{fill(texts.tradesOnly, document)}</p>
              <ul className="space-y-3 border-l-2 border-rock-200 pl-3">
                {trades.map((trade) => (
                  <li key={trade.id}>
                    <TradeLine trade={trade} messages={m} />
                  </li>
                ))}
              </ul>
              <p>
                <OneDriveLink fileId={document.onedriveId} messages={m} />
              </p>
              <div role="group" aria-labelledby={`question-${id}`} className="flex flex-wrap gap-3">
                <button
                  type="button"
                  className={secondaryButton}
                  disabled={isBusy}
                  onClick={() => answer(id, true, texts.figuresRightSaved)}
                >
                  {texts.figuresRight}
                </button>
                <button
                  type="button"
                  className={secondaryButton}
                  disabled={isBusy}
                  onClick={() => answer(id, false, fill(texts.figuresWrongSaved, document))}
                >
                  {texts.figuresWrong}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Notice {...outcome} />
    </>
  );
}
