import type { ReactNode } from "react";
import { accountLine, accountName } from "@/lib/account-text";
import type { AccountType } from "@/lib/accounts";
import type { Messages } from "@/lib/i18n";
import type { OfPerson, Topic } from "@/lib/questions";
import { list } from "./styles";

interface Question {
  id: string;
  account: { id: string; bank: string; type: AccountType; lastDigits: string; currency: string; name: string | null };
}

/** The questions about one topic, by person, each under its account's name. */
export function QuestionList<Q extends Question>({
  topic,
  people,
  likely = [],
  messages: m,
  children,
}: {
  topic: Topic;
  people: OfPerson<Q>[];
  /** Asked together, before the others. */
  likely?: { holder: { id: string }; questions: Q[]; together: ReactNode }[];
  messages: Messages;
  /** What is asked, and the answers. */
  children: (question: Q) => ReactNode;
}) {
  const count = [...likely, ...people].reduce((sum, { questions }) => sum + questions.length, 0);
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold break-words text-rock-900">
        {m.check.topics[topic]} <span className="font-normal text-rock-600">({count})</span>
      </h3>
      <div className={list}>
        {likely.map(({ holder, together }) => (
          <div key={holder.id}>{together}</div>
        ))}
        {people.map(({ holder, questions }) => {
          const Account = holder === undefined ? "h4" : "h5";
          return (
            <div key={holder?.id ?? "open"}>
              {holder !== undefined && (
                <h4 className="border-b border-rock-200 bg-rock-100 px-4 py-1.5 text-sm font-semibold break-words text-rock-800">
                  {holder?.name ?? m.accounts.holderOpenTitle}
                </h4>
              )}
              <ul className="divide-y divide-rock-200">
                {questions.map((question) => (
                  <li key={question.id} className="space-y-3 p-4 text-sm text-rock-800">
                    <div>
                      <Account id={`question-${question.id}`} className="font-medium break-words text-rock-900">
                        {accountName(question.account, m)}
                      </Account>
                      <p className="break-words text-rock-600">{accountLine(question.account, m)}</p>
                    </div>
                    {children(question)}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
