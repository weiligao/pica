import Link from "next/link";
import { accountDigits, accountName } from "@/lib/account-text";
import type { AccountType } from "@/lib/accounts";
import { fill, formatAmount, formatDay, type Messages } from "@/lib/i18n";
import { Explained } from "./Explained";
import { heading, list, textLink } from "./styles";

interface Account {
  id: string;
  bank: string;
  type: AccountType;
  lastDigits: string;
  name: string | null;
}

/** Transfers that count on one account only, and what that does to the total. */
export function OneSidedTransfers({
  transfers,
  messages: m,
}: {
  transfers: {
    payment: { id: string; statementId: string; day: string; amount: string; currency: string };
    account: Account;
    other: Account | null;
  }[];
  messages: Messages;
}) {
  const texts = m.check;
  const nameOf = (account: Account) => `${accountName(account, m)}, ${account.bank} ${accountDigits(account)}`.trim();
  if (transfers.length === 0) {
    return null;
  }
  return (
    <section id="one-sided" className="scroll-mt-4 space-y-3">
      <h2 className={heading}>
        <Explained title={texts.oneSidedTitle} closeLabel={m.common.close}>
          <p>{texts.oneSidedHint}</p>
        </Explained>
      </h2>
      <ul className={list}>
        {transfers.map(({ payment, account, other }) => (
          <li key={payment.id} className="space-y-2 p-4 text-sm text-rock-800">
            <p id={`one-sided-${payment.id}`} className="break-words">
              {fill(payment.amount.startsWith("-") ? texts.oneSidedOut : texts.oneSidedIn, {
                amount: `${payment.currency} ${formatAmount(payment.amount.replace("-", ""), m)}`,
                account: nameOf(account),
                day: formatDay(payment.day, m),
                other: other ? nameOf(other) : texts.oneSidedUnknown,
              })}
            </p>
            <Link
              href={`/accounts/${account.id}/${payment.statementId}`}
              prefetch={false}
              aria-describedby={`one-sided-${payment.id}`}
              className={`${textLink} inline-flex min-h-6 items-center`}
            >
              {texts.toStatement}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
