"use client";

import Link from "next/link";
import { accountLine, accountName } from "@/lib/account-text";
import type { Messages } from "@/lib/i18n";
import { DepositEnd, type SuggestedEnd } from "./DepositEnd";
import { Notice } from "./Notice";
import { heading, list, textLink } from "./styles";
import { send, useAction } from "./useAction";

/** The time deposits whose end Pica can only suggest, each to confirm. */
export function DepositEnds({
  ends,
  messages: m,
}: {
  ends: (SuggestedEnd & { account: Parameters<typeof accountLine>[0] & { id: string } })[];
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const texts = m.timeDeposit;
  const confirm = (accountId: string, lastDay: string) =>
    act(async () => {
      await send("POST", `/api/accounts/${accountId}/deposit-terms`, { rate: null, lastDay });
      return { text: texts.saved };
    });
  return (
    <>
      {ends.length > 0 && (
        <section className="space-y-3">
          <h2 className={heading}>{texts.checkTitle}</h2>
          <ul className={list}>
            {ends.map(({ account, lastDay, payment }) => (
              <li key={account.id} className="space-y-3 p-4">
                <p className="break-words">
                  <span className="block font-medium text-rock-900">{accountName(account, m)}</span>{" "}
                  <span className="block text-sm text-rock-600">{accountLine(account, m)}</span>
                </p>
                <DepositEnd
                  accountId={account.id}
                  end={{ lastDay, payment }}
                  isBusy={isBusy}
                  onConfirm={() => confirm(account.id, lastDay)}
                  messages={m}
                />
                <Link
                  href={`/accounts/${account.id}`}
                  prefetch={false}
                  aria-describedby={`end-${account.id}`}
                  className={`${textLink} inline-flex min-h-6 items-center text-sm`}
                >
                  {texts.otherDay}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Notice {...outcome} />
    </>
  );
}
