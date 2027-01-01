"use client";

import Link from "next/link";
import { useState } from "react";
import { accountLine, accountName } from "@/lib/account-text";
import type { AccountType } from "@/lib/accounts";
import { fill, formatPeriod, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import type { MissingRange } from "@/lib/import/missing";
import { Notice } from "./Notice";
import { field, hint, list, secondaryButton, textLink } from "./styles";
import { send, useAction } from "./useAction";

interface Missing {
  account: { id: string; bank: string; type: AccountType; lastDigits: string; currency: string; name: string | null };
  holder: { id: string; name: string } | null;
  ranges: MissingRange[];
}

const ALL = "all";
const OPEN = "open";

/** Accounts with missing statements, those of the last year first; `canAnswer` for the owner. */
export function MissingStatements({
  missing,
  canAnswer,
  messages: m,
}: {
  missing: Missing[];
  canAnswer: boolean;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const [person, setPerson] = useState(ALL);
  const [isOldShown, setIsOldShown] = useState(false);
  const texts = m.check;

  const people = new Map(missing.map(({ holder }) => [holder?.id ?? OPEN, holder?.name ?? m.accounts.holderOpenTitle]));
  // Somebody's last missing statement may be gone since they were chosen.
  const chosen = people.has(person) ? person : ALL;
  const ofPerson = missing.filter(({ holder }) => chosen === ALL || (holder?.id ?? OPEN) === chosen);
  const shown = ofPerson
    .map((entry) => ({ ...entry, ranges: entry.ranges.filter(({ isOld }) => isOldShown || !isOld) }))
    .filter(({ ranges }) => ranges.length > 0);
  const hasOld = ofPerson.some(({ ranges }) => ranges.some(({ isOld }) => isOld));

  const note = (accountId: string, firstDay: string, lastDay: string | null) =>
    act(async () => {
      await send("POST", `/api/accounts/${accountId}/absences`, { firstDay, lastDay });
      return { text: lastDay === null ? texts.closedSaved : texts.absentSaved };
    });

  return (
    <>
      <p className={hint}>{shown.length > 0 ? texts.missingHint : texts.missingEmpty}</p>
      {people.size > 1 && (
        <div className="space-y-1">
          <label htmlFor="person" className="block text-sm font-medium text-rock-900">
            {texts.person}
          </label>
          <select id="person" className={field} value={chosen} onChange={(event) => setPerson(event.target.value)}>
            <option value={ALL}>{texts.everybody}</option>
            {[...people].map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>
      )}
      {shown.length > 0 && (
        <ul className={list}>
          {shown.map(({ account, ranges }) => {
            const count = ranges.reduce((sum, range) => sum + range.count, 0);
            return (
              <li key={account.id}>
                <details>
                  <summary className="cursor-pointer px-4 py-3 text-sm break-words text-rock-800 hover:bg-rock-100">
                    <span className="font-medium text-rock-900">{accountName(account, m)}</span>{" "}
                    <span className="block text-rock-600">{accountLine(account, m)}</span>{" "}
                    <span className="block text-alert">
                      {count === 1 ? texts.missingOne : fill(texts.missingMany, { count: String(count) })}
                    </span>
                  </summary>
                  <ul className="space-y-4 px-4 pt-1 pb-4 text-sm text-rock-800">
                    {ranges.map(({ firstDay, lastDay, isLast }) => {
                      const id = `missing-${account.id}-${firstDay}`;
                      return (
                        <li key={firstDay} className="space-y-2">
                          <p id={id}>{formatPeriod({ firstDay, lastDay }, m)}</p>
                          {canAnswer && (
                            <div role="group" aria-labelledby={id} className="flex flex-wrap gap-3">
                              <button
                                type="button"
                                className={secondaryButton}
                                disabled={isBusy}
                                onClick={() => note(account.id, firstDay, lastDay)}
                              >
                                {texts.absent}
                              </button>
                              {isLast && (
                                <button
                                  type="button"
                                  className={secondaryButton}
                                  disabled={isBusy}
                                  onClick={() => note(account.id, firstDay, null)}
                                >
                                  {texts.accountClosed}
                                </button>
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}
                    <li>
                      <Link href={localePath(m.locale, `/accounts/${account.id}`)} className={textLink}>
                        {texts.toAccount}
                      </Link>
                    </li>
                  </ul>
                </details>
              </li>
            );
          })}
        </ul>
      )}
      {hasOld && !isOldShown && (
        <button type="button" className={secondaryButton} onClick={() => setIsOldShown(true)}>
          {texts.showOld}
        </button>
      )}
      <Notice {...outcome} />
    </>
  );
}
