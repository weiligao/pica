"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { INTERVALS, typedFigure, type Extra, type Interval, type Plan } from "@/lib/amortization";
import { fill, formatAmount, formatDay, formatFigure, type Messages } from "@/lib/i18n";
import { Confirm } from "./Confirm";
import { Explained } from "./Explained";
import { Notice } from "./Notice";
import { RemoveButton } from "./RemoveButton";
import { Select } from "./Select";
import { field, heading, hint, list, primaryButton, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

type Kind = "repayment" | "payment" | "once";

function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1 text-sm font-medium text-rock-900">
      <span className="block">{label}</span>
      {children}
    </label>
  );
}

/** How a mortgage or loan is to be paid back: every plan and single repayment, and a form for a new one. */
export function AmortizationPlans({
  accountId,
  currency,
  plans,
  extras,
  rate,
  fixedUntil,
  messages: m,
}: {
  accountId: string;
  currency: string;
  /** Oldest first. */
  plans: (Plan & { id: string })[];
  extras: (Extra & { id: string })[];
  /** What the latest document says, to start from. */
  rate: string | null;
  fixedUntil: string | null;
  messages: Messages;
}) {
  const texts = m.amortization;
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const [isOpen, setIsOpen] = useState(false);
  const empty = { kind: "repayment" as Kind, amount: "", every: INTERVALS[0] as Interval, firstDay: "", lastDay: "" };
  const [wanted, setWanted] = useState({ ...empty, rate: rate ?? "" });
  const set = (part: Partial<typeof wanted>) => setWanted((current) => ({ ...current, ...part }));
  const formId = useId();
  const isPayment = wanted.kind === "payment";
  const isOnce = wanted.kind === "once";

  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      const amount = typedFigure(wanted.amount, 2);
      const typedRate = typedFigure(wanted.rate, 6);
      if (amount === null || (isPayment && typedRate === null)) {
        return { text: texts.notAFigure, isError: true };
      }
      if (!isOnce && wanted.lastDay && wanted.lastDay < wanted.firstDay) {
        return { text: texts.endsBefore, isError: true };
      }
      if (isOnce) {
        await send("POST", `/api/accounts/${accountId}/repayments`, { day: wanted.firstDay, amount });
      } else {
        await send("POST", `/api/accounts/${accountId}/plans`, {
          ...{ amount, every: wanted.every, firstDay: wanted.firstDay, lastDay: wanted.lastDay || null },
          rate: isPayment ? typedRate : null,
        });
      }
      setIsOpen(false);
      setWanted({ ...empty, rate: rate ?? "" });
      return { text: texts.saved };
    });
  };
  const remove = (path: string) =>
    act(async () => {
      await send("DELETE", path);
      return { text: texts.removed };
    });

  const money = (amount: string) => `${currency} ${formatAmount(amount, m)}`;
  const rows = [
    ...plans.map(({ id, firstDay, lastDay, every, amount, rate: yearly }) => {
      const first = formatDay(firstDay, m);
      const per = fill(texts.per[every], { amount: money(amount) });
      return {
        path: `/api/plans/${id}`,
        what: yearly === null ? per : fill(texts.withInterest, { per, rate: formatFigure(yearly, m) }),
        when:
          lastDay === null ? fill(texts.from, { first }) : fill(texts.fromTo, { first, last: formatDay(lastDay, m) }),
        label: fill(texts.remove, { first }),
        question: { ...texts.confirmRemove, title: fill(texts.confirmRemove.title, { first }) },
      };
    }),
    ...extras.map(({ id, day: date, amount }) => {
      const day = formatDay(date, m);
      return {
        path: `/api/repayments/${id}`,
        what: fill(texts.once, { amount: money(amount) }),
        when: day,
        label: fill(texts.removeOnce, { day }),
        question: { ...texts.confirmRemoveOnce, title: fill(texts.confirmRemoveOnce.title, { day }) },
      };
    }),
  ];

  return (
    <div className="space-y-3 pt-3">
      <h3 className={heading}>
        <Explained title={texts.plan} closeLabel={m.common.close}>
          <p>{texts.planHint}</p>
          <p>{texts.planChange}</p>
        </Explained>
      </h3>
      {rows.length === 0 && <p className={hint}>{texts.planEmpty}</p>}
      {rows.length > 0 && (
        <ul className={list}>
          {rows.map(({ path, what, when, label, question }) => (
            <li key={path} className="flex items-center justify-between gap-3 px-4 py-2 text-sm text-rock-900">
              <span className="min-w-0 py-1">
                <span className="block font-medium">{what}</span> <span className="block text-rock-600">{when}</span>
              </span>
              <Confirm
                question={question}
                cancelLabel={m.common.cancel}
                onConfirm={() => remove(path)}
                trigger={(ask) => <RemoveButton label={label} disabled={isBusy} onClick={ask} />}
              />
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        className={secondaryButton}
        aria-expanded={isOpen}
        aria-controls={isOpen ? formId : undefined}
        onClick={() => setIsOpen(!isOpen)}
      >
        {texts.add}
      </button>
      {isOpen && (
        <form id={formId} onSubmit={submit} className="space-y-4 rounded-md border border-rock-200 bg-surface p-4">
          <Labeled label={texts.kind}>
            <Select
              value={wanted.kind}
              onChange={(event) => {
                const kind = event.target.value as Kind;
                set({
                  kind,
                  ...(kind === "payment" && { every: "month", lastDay: wanted.lastDay || (fixedUntil ?? "") }),
                });
              }}
            >
              <option value="repayment">{texts.kinds.repayment}</option>
              <option value="payment">{texts.kinds.payment}</option>
              <option value="once">{texts.kinds.once}</option>
            </Select>
          </Labeled>
          <Labeled label={fill(isPayment ? texts.payment : texts.amount, { currency })}>
            <input
              className={`${field} sm:max-w-xs`}
              inputMode="decimal"
              autoComplete="off"
              maxLength={20}
              required
              value={wanted.amount}
              onChange={(event) => set({ amount: event.target.value })}
            />
          </Labeled>
          {!isOnce && (
            <Labeled label={texts.every}>
              <Select value={wanted.every} onChange={(event) => set({ every: event.target.value as Interval })}>
                {INTERVALS.map((every) => (
                  <option key={every} value={every}>
                    {texts.intervals[every]}
                  </option>
                ))}
              </Select>
            </Labeled>
          )}
          {isPayment && (
            <Labeled label={texts.rate}>
              <input
                className={`${field} sm:max-w-xs`}
                inputMode="decimal"
                autoComplete="off"
                maxLength={10}
                required
                value={wanted.rate}
                onChange={(event) => set({ rate: event.target.value })}
              />
            </Labeled>
          )}
          <Labeled label={isOnce ? texts.day : texts.firstDay}>
            <input
              type="date"
              className={`${field} sm:max-w-xs`}
              required
              min="1950-01-01"
              max="2199-12-31"
              value={wanted.firstDay}
              onChange={(event) => set({ firstDay: event.target.value })}
            />
          </Labeled>
          {!isOnce && (
            <Labeled label={isPayment ? texts.lastDayFixed : texts.lastDay}>
              <input
                type="date"
                className={`${field} sm:max-w-xs`}
                required={isPayment}
                min="1950-01-01"
                max="2199-12-31"
                value={wanted.lastDay}
                onChange={(event) => set({ lastDay: event.target.value })}
              />
            </Labeled>
          )}
          <button type="submit" className={primaryButton} disabled={isBusy}>
            {texts.save}
          </button>
        </form>
      )}
      <Notice {...outcome} />
    </div>
  );
}
