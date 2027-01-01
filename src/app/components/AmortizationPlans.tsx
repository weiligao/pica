"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { INTERVALS, typedFigure, type Interval, type Plan } from "@/lib/amortization";
import { fill, formatAmount, formatDay, formatFigure, type Messages } from "@/lib/i18n";
import { Explained } from "./Explained";
import { Notice } from "./Notice";
import { RemoveButton } from "./RemoveButton";
import { Select } from "./Select";
import { field, heading, hint, list, primaryButton, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

type Kind = "repayment" | "payment";

function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1 text-sm font-medium text-rock-900">
      <span className="block">{label}</span>
      {children}
    </label>
  );
}

/** How a mortgage or loan is to be paid back: every plan, and a form for a new one. */
export function AmortizationPlans({
  accountId,
  currency,
  plans,
  rate,
  fixedUntil,
  messages: m,
}: {
  accountId: string;
  currency: string;
  /** Oldest first. */
  plans: (Plan & { id: string })[];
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

  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      const amount = typedFigure(wanted.amount, 2);
      const typedRate = typedFigure(wanted.rate, 6);
      if (amount === null || (isPayment && typedRate === null)) {
        return { text: texts.notAFigure, isError: true };
      }
      if (wanted.lastDay && wanted.lastDay < wanted.firstDay) {
        return { text: texts.endsBefore, isError: true };
      }
      await send("POST", `/api/accounts/${accountId}/plans`, {
        ...{ amount, every: wanted.every, firstDay: wanted.firstDay, lastDay: wanted.lastDay || null },
        rate: isPayment ? typedRate : null,
      });
      setIsOpen(false);
      setWanted({ ...empty, rate: rate ?? "" });
      return { text: texts.saved };
    });
  };
  const remove = (id: string) =>
    act(async () => {
      await send("DELETE", `/api/plans/${id}`);
      return { text: texts.removed };
    });

  return (
    <div className="space-y-3 pt-3">
      <h3 className={heading}>
        <Explained title={texts.plan} closeLabel={m.common.close}>
          <p>{texts.planHint}</p>
          <p>{texts.planChange}</p>
        </Explained>
      </h3>
      {plans.length === 0 && <p className={hint}>{texts.planEmpty}</p>}
      {plans.length > 0 && (
        <ul className={list}>
          {plans.map((plan) => {
            const first = formatDay(plan.firstDay, m);
            const per = fill(texts.per[plan.every], { amount: `${currency} ${formatAmount(plan.amount, m)}` });
            return (
              <li key={plan.id} className="flex items-center justify-between gap-3 px-4 py-2 text-sm text-rock-900">
                <span className="min-w-0 py-1">
                  <span className="block font-medium">
                    {plan.rate === null ? per : fill(texts.withInterest, { per, rate: formatFigure(plan.rate, m) })}
                  </span>{" "}
                  <span className="block text-rock-600">
                    {plan.lastDay === null
                      ? fill(texts.from, { first })
                      : fill(texts.fromTo, { first, last: formatDay(plan.lastDay, m) })}
                  </span>
                </span>
                <RemoveButton
                  label={fill(texts.remove, { first })}
                  disabled={isBusy}
                  onClick={() => window.confirm(fill(texts.confirmRemove, { first })) && remove(plan.id)}
                />
              </li>
            );
          })}
        </ul>
      )}
      <button
        type="button"
        className={secondaryButton}
        aria-expanded={isOpen}
        aria-controls={isOpen ? formId : undefined}
        onClick={() => setIsOpen(!isOpen)}
      >
        {plans.length === 0 ? texts.add : texts.addNew}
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
          <Labeled label={texts.every}>
            <Select value={wanted.every} onChange={(event) => set({ every: event.target.value as Interval })}>
              {INTERVALS.map((every) => (
                <option key={every} value={every}>
                  {texts.intervals[every]}
                </option>
              ))}
            </Select>
          </Labeled>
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
          <Labeled label={texts.firstDay}>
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
          <button type="submit" className={primaryButton} disabled={isBusy}>
            {texts.save}
          </button>
        </form>
      )}
      <Notice {...outcome} />
    </div>
  );
}
