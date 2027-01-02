"use client";

import type { AccountType } from "@/lib/accounts";
import { fill, type Messages } from "@/lib/i18n";
import type { OfPerson } from "@/lib/questions";
import { Answers } from "./Answers";
import { Explained } from "./Explained";
import { Notice } from "./Notice";
import { OneDriveLink } from "./OneDriveLink";
import { QuestionList } from "./QuestionList";
import { TradeLine, type TradeShown } from "./TradeLine";
import { send, useAction } from "./useAction";

/** Whether the purchases, sales, payouts and fees of a document are right that it doesn't prove. */
export function TradeQuestions({
  people,
  messages: m,
}: {
  people: OfPerson<{
    id: string;
    account: { id: string; bank: string; type: AccountType; lastDigits: string; currency: string; name: string | null };
    document: { onedriveId: string; name: string; folder: string };
    trades: TradeShown[];
  }>[];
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
      {people.length > 0 && (
        <QuestionList topic="trades" people={people} messages={m}>
          {({ id, document, trades }) => (
            <>
              <div className="font-medium break-words text-rock-900">
                <Explained title={texts.titles.trades} titleId={`asked-${id}`} closeLabel={m.common.close}>
                  <p>{fill(texts.tradesOnly, document)}</p>
                  <p>{texts.compare}</p>
                </Explained>
              </div>
              <ul className="space-y-3 border-l-2 border-rock-200 pl-3">
                {trades.map((trade) => (
                  <li key={trade.id}>
                    <TradeLine trade={trade} messages={m} />
                  </li>
                ))}
              </ul>
              <p>
                <OneDriveLink fileId={document.onedriveId} messages={m} isButton />
              </p>
              <Answers
                id={id}
                answers={[
                  {
                    label: texts.figuresRight,
                    what: texts.whatRight,
                    isBest: false,
                    give: () => answer(id, true, texts.figuresRightSaved),
                  },
                  {
                    label: texts.figuresWrong,
                    what: texts.whatWrong,
                    isBest: false,
                    give: () => answer(id, false, fill(texts.figuresWrongSaved, document)),
                  },
                ]}
                isBusy={isBusy}
              />
            </>
          )}
        </QuestionList>
      )}
      <Notice {...outcome} />
    </>
  );
}
