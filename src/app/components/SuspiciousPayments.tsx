"use client";

import Link from "next/link";
import { accountDigits, accountName } from "@/lib/account-text";
import type { AccountType } from "@/lib/accounts";
import { fill, formatAmount, formatDay, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import type { Reason, Suspicious } from "@/lib/suspicious";
import { Amount } from "./Amount";
import { Notice } from "./Notice";
import { hint, list, secondaryButton, textLink } from "./styles";
import { send, useAction } from "./useAction";

interface Payment {
  id: string;
  day: string;
  amount: string;
  text: string;
  payee: string | null;
  statementId: string;
  account: { id: string; bank: string; type: AccountType; lastDigits: string; currency: string; name: string | null };
}

function textOf(payment: Payment, reason: Reason<Payment>, m: Messages): string {
  const text = m.check.suspicions[reason.kind];
  const payee = payment.payee ?? "";
  switch (reason.kind) {
    case "twice": {
      const { day, account } = reason.earlier;
      return fill(account.id === payment.account.id ? text : m.check.twiceElsewhere, {
        day: formatDay(day, m),
        account: `${accountName(account, m)} ${accountDigits(account)}`,
      });
    }
    case "high":
      return fill(text, {
        payee,
        amount: `${payment.account.currency} ${formatAmount(reason.most.replace("-", ""), m)}`,
      });
    case "unknown":
      return fill(text, { payee });
    case "overdue":
      return fill(text, { every: m.check.rhythms[reason.every], day: formatDay(payment.day, m) });
  }
}

/** Payments that stand out, each with why, until somebody says that they are in order. */
export function SuspiciousPayments({ found, messages: m }: { found: Suspicious<Payment>[]; messages: Messages }) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const texts = m.check;
  return (
    <>
      <p className={hint}>{found.length === 0 ? texts.suspiciousEmpty : texts.suspiciousWarning}</p>
      {found.length > 0 && (
        <ul className={list}>
          {found.map(({ payment, reasons }) => {
            const { id, day, amount, text, account, statementId } = payment;
            const kinds = reasons.map(({ kind }) => kind);
            const key = `suspicious-${id}-${kinds.join("-")}`;
            return (
              <li key={key} className="space-y-3 p-4 text-sm text-rock-800">
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-3">
                    <h3 id={key} className="min-w-0 font-medium break-words text-rock-900">
                      {text}
                    </h3>
                    <Amount amount={amount} currency={account.currency} messages={m} />
                  </div>
                  <p className="break-words text-rock-600">
                    {!kinds.includes("overdue") && `${formatDay(day, m)} · `}
                    {accountName(account, m)} <span className="whitespace-nowrap">{accountDigits(account)}</span>
                  </p>
                  {reasons.map((reason) => (
                    <p key={reason.kind} className="break-words">
                      {textOf(payment, reason, m)}
                    </p>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <button
                    type="button"
                    className={secondaryButton}
                    aria-describedby={key}
                    disabled={isBusy}
                    onClick={() =>
                      act(async () => {
                        await send("POST", `/api/payments/${id}/checks`, { kinds });
                        return { text: texts.inOrderSaved };
                      })
                    }
                  >
                    {texts.inOrder}
                  </button>
                  <Link
                    href={localePath(m.locale, `/accounts/${account.id}/${statementId}`)}
                    prefetch={false}
                    aria-describedby={key}
                    className={`${textLink} inline-flex min-h-6 items-center`}
                  >
                    {texts.toStatement}
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Notice {...outcome} />
    </>
  );
}
