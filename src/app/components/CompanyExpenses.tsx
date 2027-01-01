"use client";

import Link from "next/link";
import { useId, useState } from "react";
import type { Category } from "@/lib/categories";
import {
  asTable,
  costs,
  type ExpenseMonth,
  possibleSalaries,
  type Repayment,
  type Salary,
} from "@/lib/company-expenses";
import type { Sum } from "@/lib/currency";
import { fill, formatDay, formatMonth, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { Amount } from "./Amount";
import { CopyButton } from "./CopyButton";
import { Notice } from "./Notice";
import { Select } from "./Select";
import { hint, list, secondaryButton, primaryButton, dangerButton } from "./styles";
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
  salaryDay: string | null;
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

const nameOf = ({ payee, text }: Payment) => payee ?? text;
const categoryOf = ({ category }: Payment, m: Messages) => (category ? m.categories[category] : m.categoryForm.open);

/** Leads to the statement, where the mark can be taken away. */
function PaymentLink({ payment, note, messages: m }: { payment: Payment; note: string; messages: Messages }) {
  const { day, amount, currency, accountId, statementId } = payment;
  return (
    <Link
      href={localePath(m.locale, `/accounts/${accountId}/${statementId}`)}
      prefetch={false}
      className="flex min-w-0 grow items-start justify-between gap-3 px-4 py-3 text-sm text-rock-800 hover:bg-rock-100"
    >
      <span className="min-w-0">
        <span className="block break-words text-rock-900">{nameOf(payment)}</span>{" "}
        <span className="block break-words text-rock-600">
          {formatDay(day, m)} · {note}
        </span>
      </span>{" "}
      <Amount amount={amount.replace("-", "")} currency={currency} messages={m} />
    </Link>
  );
}

/** Copies expenses with their sum as a table, to hand them in. */
function CopyExpenses({ expenses, messages: m }: { expenses: Payment[]; messages: Messages }) {
  const texts = m.companyExpenses;
  const table = asTable([
    [texts.day, texts.payee, m.categoryForm.category, texts.amount, texts.currency],
    ...expenses.map((expense) => [
      // As spreadsheets read it: 30.11.2026, and amounts without a separator.
      expense.day.split("-").reverse().join("."),
      nameOf(expense),
      categoryOf(expense, m),
      expense.amount.replace("-", ""),
      expense.currency,
    ]),
    ...costs(expenses).map(({ sum, currency }) => [texts.together, "", "", sum, currency]),
  ]);
  // A new one for other expenses, as "copied" would be wrong then.
  return <CopyButton key={table} text={table} messages={{ ...m.copy, button: texts.copy }} />;
}

/** Instead of a salary's ID. */
const SEPARATE = "separate";
/** An employer pays expenses back with one of the next salaries. */
const MAX_SALARIES = 6;
const checkbox = "size-6 shrink-0 accent-accent";

/**
 * What one person didn't get back yet, by month. They choose which of it to hand in, and which was paid back or
 * declined, as some can be handed in later or be paid back later than others.
 */
export function OpenExpenses({
  months,
  salaries,
  messages: m,
}: {
  /** With only the open expenses. */
  months: ExpenseMonth<Payment>[];
  /** Of the same person. */
  salaries: Salary[];
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const texts = m.companyExpenses;
  const [ticked, setTicked] = useState<string[]>([]);
  const [wanted, setWanted] = useState<string | null>(null);
  const selectId = useId();
  // Oldest first, as in the table to hand in.
  const chosen = months
    .flatMap(({ expenses }) => expenses)
    .filter(({ id }) => ticked.includes(id))
    .sort((a, b) => a.day.localeCompare(b.day));
  const possible = possibleSalaries(chosen, salaries).slice(0, MAX_SALARIES);
  const salaryId =
    [...possible.map(({ id }) => id), SEPARATE].find((id) => id === wanted) ?? possible[0]?.id ?? SEPARATE;
  const tick = (ids: string[], isTicked: boolean) =>
    setTicked([...ticked.filter((id) => !ids.includes(id)), ...(isTicked ? ids : [])]);
  const save = (method: "PATCH" | "DELETE", how: object, text: string) =>
    act(async () => {
      await send(method, "/api/company-expenses", { paymentIds: chosen.map(({ id }) => id), ...how });
      setTicked([]);
      setWanted(null);
      return { text };
    });
  return (
    <div className="space-y-3">
      {months.length > 0 && (
        <div className="divide-y divide-rock-200 rounded-md border border-rock-200 bg-surface">
          {months.map(({ month, expenses, open }) => {
            const ids = expenses.map(({ id }) => id);
            return (
              <section key={month} className="group" aria-label={formatMonth(month, m)}>
                <div className="flex items-center justify-between gap-3 bg-rock-50 pr-4 group-first:rounded-t-md text-sm font-medium text-rock-900">
                  <label className="flex min-h-11 cursor-pointer items-center gap-4 pl-4">
                    <input
                      type="checkbox"
                      className={checkbox}
                      checked={ids.every((id) => ticked.includes(id))}
                      onChange={(event) => tick(ids, event.target.checked)}
                    />
                    <h3>{formatMonth(month, m)}</h3>
                  </label>
                  <span className="text-right">
                    <Sums sums={open} messages={m} />
                  </span>
                </div>
                <ul className="divide-y divide-rock-200 border-t border-rock-200">
                  {expenses.map((expense) => (
                    <li key={expense.id} className="flex items-stretch">
                      <label className="flex cursor-pointer items-center pl-4">
                        <input
                          type="checkbox"
                          className={checkbox}
                          aria-label={fill(texts.choose, { name: nameOf(expense), date: formatDay(expense.day, m) })}
                          checked={ticked.includes(expense.id)}
                          onChange={(event) => tick([expense.id], event.target.checked)}
                        />
                      </label>
                      <PaymentLink payment={expense} note={categoryOf(expense, m)} messages={m} />
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          {chosen.length === 0 ? (
            <p className={`${hint} px-4 py-3`}>{texts.chooseHint}</p>
          ) : (
            <div className="space-y-3 px-4 py-3">
              <dl className="flex justify-between gap-3 text-sm font-medium text-rock-900">
                <dt>{texts.chosen}</dt>
                <dd className="text-right">
                  <Sums sums={costs(chosen)} messages={m} />
                </dd>
              </dl>
              <div className="flex flex-col sm:flex-row">
                <CopyExpenses expenses={chosen} messages={m} />
              </div>
              {possible.length === 0 && <p className={hint}>{texts.noSalary}</p>}
              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
                {possible.length > 0 && (
                  <div className="space-y-1">
                    <label htmlFor={selectId} className="block text-sm font-medium text-rock-900">
                      {texts.repaidWith}
                    </label>
                    <Select id={selectId} value={salaryId} onChange={(event) => setWanted(event.target.value)}>
                      {possible.map(({ id, day }) => (
                        <option key={id} value={id}>
                          {fill(texts.salaryOf, { date: formatDay(day, m) })}
                        </option>
                      ))}
                      <option value={SEPARATE}>{texts.separate}</option>
                    </Select>
                  </div>
                )}
                <button
                  type="button"
                  className={primaryButton}
                  disabled={isBusy}
                  onClick={() =>
                    salaryId === SEPARATE
                      ? save("PATCH", { isRepaid: true }, texts.savedRepaid)
                      : save("PATCH", { salaryId }, texts.savedWithSalary)
                  }
                >
                  {texts.setRepaid}
                </button>
                <button
                  type="button"
                  className={dangerButton}
                  disabled={isBusy}
                  onClick={() => save("DELETE", {}, texts.savedDeclined)}
                >
                  {texts.decline}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      <Notice {...outcome} />
    </div>
  );
}

/** What of a month was paid back, folded. */
export function RepaidExpenses({
  month: { month, expenses },
  messages: m,
}: {
  /** With only those paid back. */
  month: ExpenseMonth<Payment>;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const texts = m.companyExpenses;
  const byHand = expenses.filter(({ isRepaid }) => isRepaid);
  const howOf = ({ repaidOn, salaryDay }: ExpenseMonth<Payment>["expenses"][number]) =>
    repaidOn === null
      ? texts.repaid
      : fill(salaryDay ? texts.repaidWithSalary : texts.repaidOn, { date: formatDay(repaidOn, m) });
  const hows = [...new Set(expenses.map(howOf))];
  return (
    <details className="rounded-md border border-rock-200 bg-surface">
      <summary className="cursor-pointer px-4 py-3 text-sm hover:bg-rock-100">
        <h3 className="inline font-medium text-rock-900">{formatMonth(month, m)}</h3>{" "}
        <span className="ml-1 inline-block rounded-full bg-good/10 px-2.5 py-0.5 text-xs font-semibold text-good">
          {hows.length === 1 ? hows[0] : texts.repaid}
        </span>
      </summary>
      <ul className="divide-y divide-rock-200 border-t border-rock-200">
        {expenses.map((expense) => (
          <li key={expense.id}>
            <PaymentLink
              payment={expense}
              note={hows.length === 1 ? categoryOf(expense, m) : `${categoryOf(expense, m)} · ${howOf(expense)}`}
              messages={m}
            />
          </li>
        ))}
      </ul>
      <div className="space-y-3 border-t border-rock-200 px-4 py-3">
        <dl className="flex justify-between gap-3 text-sm font-medium text-rock-900">
          <dt>{texts.together}</dt>
          <dd className="text-right">
            <Sums sums={costs(expenses)} messages={m} />
          </dd>
        </dl>
        <div className="flex flex-wrap gap-3">
          <CopyExpenses expenses={expenses} messages={m} />
          {byHand.length > 0 && (
            <button
              type="button"
              className={secondaryButton}
              disabled={isBusy}
              onClick={() =>
                act(async () => {
                  const paymentIds = byHand.map(({ id }) => id);
                  await send("PATCH", "/api/company-expenses", { paymentIds, isRepaid: false });
                  return { text: null };
                })
              }
            >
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
          <li key={repayment.id}>
            <PaymentLink
              payment={repayment}
              note={
                repayment.month
                  ? fill(texts.forMonth, { month: formatMonth(repayment.month, messages) })
                  : texts.withoutMonth
              }
              messages={messages}
            />
          </li>
        ))}
      </ul>
      {repayments.some(({ month }) => month === null) && <p className={hint}>{texts.withoutMonthHint}</p>}
    </section>
  );
}
