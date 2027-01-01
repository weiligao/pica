"use client";

import Link from "next/link";
import { useState } from "react";
import type { Category } from "@/lib/categories";
import { asTable, type ExpenseMonth, type Repayment } from "@/lib/company-expenses";
import type { Sum } from "@/lib/currency";
import { fill, formatDay, formatMonth, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { Amount } from "./Amount";
import { CopyButton } from "./CopyButton";
import { Notice } from "./Notice";
import { hint, list, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

interface Payment {
  id: string;
  day: string;
  amount: string;
  currency: string;
  text: string;
  payee: string | null;
  category: Category | null;
  isRepaid: boolean;
  accountId: string;
  statementId: string;
}

/** One sum per currency, as each is paid back by itself. */
export function Sums({ sums, messages }: { sums: Sum[]; messages: Messages }) {
  return sums.map(({ currency, sum }) => (
    <span key={currency} className="block">
      <Amount amount={sum} currency={currency} messages={messages} />
    </span>
  ));
}

/** Leads to the statement, where the mark can be taken away. */
function PaymentRow({ payment, note, messages: m }: { payment: Payment; note: string; messages: Messages }) {
  const { day, amount, currency, text, payee, accountId, statementId } = payment;
  return (
    <li>
      <Link
        href={localePath(m.locale, `/accounts/${accountId}/${statementId}`)}
        prefetch={false}
        className="flex items-start justify-between gap-3 px-4 py-3 text-sm text-rock-800 hover:bg-rock-100"
      >
        <span className="min-w-0">
          <span className="block break-words text-rock-900">{payee ?? text}</span>{" "}
          <span className="block break-words text-rock-600">
            {formatDay(day, m)} · {note}
          </span>
        </span>{" "}
        <Amount amount={amount.replace("-", "")} currency={currency} messages={m} />
      </Link>
    </li>
  );
}

/** A month's expenses to hand in, and whether they were paid back. Folded once all were. */
export function ExpensesOfMonth({
  month: { month, expenses, sums, open },
  messages: m,
}: {
  month: ExpenseMonth<Payment>;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const texts = m.companyExpenses;
  // Only at first: a month that was just paid back stays open, with the focus and the notice in it.
  const [isOpen] = useState(open.length > 0);
  const name = formatMonth(month, m);
  const categoryOf = ({ category }: Payment) => (category ? m.categories[category] : m.categoryForm.open);
  const waiting = expenses.filter(({ isRepaid, repaidOn }) => !isRepaid && repaidOn === null);
  const byHand = expenses.filter(({ isRepaid }) => isRepaid);
  const repaidOn = expenses.find((expense) => expense.repaidOn !== null)?.repaidOn;
  const partly = waiting.length < expenses.length ? texts.partlyOpen : texts.open;
  const repaid = repaidOn ? fill(texts.repaidOn, { date: formatDay(repaidOn, m) }) : texts.repaid;
  const table = asTable([
    [texts.day, texts.payee, m.categoryForm.category, texts.amount, texts.currency],
    ...expenses.map((expense) => [
      // As spreadsheets read it: 30.11.2026, and amounts without a separator.
      expense.day.split("-").reverse().join("."),
      expense.payee ?? expense.text,
      categoryOf(expense),
      expense.amount.replace("-", ""),
      expense.currency,
    ]),
    ...sums.map(({ sum, currency }) => [texts.together, "", "", sum, currency]),
  ]);
  const save = (isRepaid: boolean, some: Payment[]) =>
    act(async () => {
      await send("PATCH", "/api/company-expenses", { paymentIds: some.map(({ id }) => id), isRepaid });
      return { text: isRepaid ? texts.savedRepaid : texts.savedOpen };
    });
  return (
    <details open={isOpen} className="rounded-md border border-rock-200 bg-surface">
      <summary className="cursor-pointer px-4 py-3 text-sm hover:bg-rock-100">
        <h3 className="inline font-medium text-rock-900">{name}</h3>{" "}
        <span className="text-rock-600">· {waiting.length > 0 ? partly : repaid}</span>
      </summary>
      <ul className="divide-y divide-rock-200 border-t border-rock-200">
        {expenses.map((expense) => (
          <PaymentRow key={expense.id} payment={expense} note={categoryOf(expense)} messages={m} />
        ))}
      </ul>
      <div className="space-y-3 border-t border-rock-200 px-4 py-3">
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between gap-3 font-medium text-rock-900">
            <dt>{texts.together}</dt>
            <dd className="text-right">
              <Sums sums={sums} messages={m} />
            </dd>
          </div>
          {waiting.length > 0 && waiting.length < expenses.length && (
            <div className="flex justify-between gap-3 text-rock-800">
              <dt>{texts.open}</dt>
              <dd className="text-right">
                <Sums sums={open} messages={m} />
              </dd>
            </div>
          )}
        </dl>
        <div className="flex flex-wrap gap-3">
          <CopyButton text={table} messages={{ ...m.copy, button: texts.copy }} />
          {waiting.length > 0 && (
            <button type="button" className={secondaryButton} disabled={isBusy} onClick={() => save(true, waiting)}>
              {texts.setRepaid}
            </button>
          )}
          {waiting.length === 0 && byHand.length > 0 && (
            <button type="button" className={secondaryButton} disabled={isBusy} onClick={() => save(false, byHand)}>
              {texts.setOpen}
            </button>
          )}
        </div>
        <Notice {...outcome} />
      </div>
    </details>
  );
}

/** What the employer paid back, and for which month. */
export function Repayments({ repayments, messages }: { repayments: Repayment<Payment>[]; messages: Messages }) {
  const texts = messages.companyExpenses;
  return (
    <section className="space-y-3">
      <h3 className="text-sm font-medium text-rock-900">{texts.repayments}</h3>
      <ul className={list}>
        {repayments.map((repayment) => (
          <PaymentRow
            key={repayment.id}
            payment={repayment}
            note={
              repayment.month
                ? fill(texts.forMonth, { month: formatMonth(repayment.month, messages) })
                : texts.withoutMonth
            }
            messages={messages}
          />
        ))}
      </ul>
      {repayments.some(({ month }) => month === null) && <p className={hint}>{texts.withoutMonthHint}</p>}
    </section>
  );
}
