"use client";

import Link from "next/link";
import { fill, formatDay, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { Amount } from "./Amount";
import { Disclosure } from "./Disclosure";
import { Notice } from "./Notice";
import { hint, list, secondaryButton, textLink } from "./styles";
import { send, useAction } from "./useAction";

/** Rent and upkeep that belongs to no property yet, by payee, with a button to assign it to this one. */
export function UnassignedPayments({
  propertyId,
  payments,
  isOpen,
  messages: m,
}: {
  propertyId: string;
  /** The newest of each payee, and how many there are. */
  payments: {
    id: string;
    day: string;
    amount: string;
    text: string;
    payee: string | null;
    currency: string;
    accountId: string;
    statementId: string;
    count: number;
  }[];
  isOpen: boolean;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const texts = m.propertyPayments;
  return (
    <>
      {payments.length > 0 && (
        <Disclosure title={fill(texts.unassigned, { count: String(payments.length) })} isOpen={isOpen}>
          <p className={hint}>{texts.unassignedHint}</p>
          <ul className={list}>
            {payments.map(({ id, day, amount, text, payee, currency, count, accountId, statementId }) => {
              const name = payee ?? text;
              return (
                <li key={id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                  <span className="min-w-0 text-rock-600">
                    <Link
                      href={localePath(m.locale, `/accounts/${accountId}/${statementId}`)}
                      prefetch={false}
                      className={`${textLink} inline-flex min-h-6 items-center break-words`}
                    >
                      {name}
                    </Link>{" "}
                    <span className="block">
                      {count > 1
                        ? fill(texts.newestOf, { count: String(count), day: formatDay(day, m) })
                        : formatDay(day, m)}
                      {": "}
                      <Amount amount={amount} currency={currency} messages={m} />
                    </span>
                  </span>{" "}
                  <button
                    type="button"
                    className={secondaryButton}
                    aria-label={fill(texts.saveFor, { action: texts.assign, text: name })}
                    disabled={isBusy}
                    onClick={() =>
                      act(async () => {
                        await send("PATCH", `/api/payments/${id}/property`, {
                          parts: [{ propertyId, weight: "1.00" }],
                          isForPayee: payee !== null,
                        });
                        return {
                          text: payee ? fill(m.categoryForm.savedForPayee, { payee }) : m.categoryForm.saved,
                        };
                      })
                    }
                  >
                    {texts.assign}
                  </button>
                </li>
              );
            })}
          </ul>
        </Disclosure>
      )}
      <Notice {...outcome} />
    </>
  );
}
