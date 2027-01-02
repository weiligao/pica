"use client";

import { useId, useState, type FormEvent } from "react";
import { typedFigure } from "@/lib/amortization";
import type { Messages } from "@/lib/i18n";
import { DepositEnd, type SuggestedEnd } from "./DepositEnd";
import { DepositFigures } from "./DepositFigures";
import { Explained } from "./Explained";
import { Notice } from "./Notice";
import { field, heading, hint, primaryButton, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

/** The interest of a time deposit and when it ends, with a form for what its statement doesn't say. */
export function DepositTerms({
  accountId,
  terms,
  isTyped,
  suggested,
  messages: m,
}: {
  accountId: string;
  terms: { rate: string | null; lastDay: string } | null;
  isTyped: boolean;
  /** To confirm, if no end is known. */
  suggested: SuggestedEnd | undefined;
  messages: Messages;
}) {
  const texts = m.timeDeposit;
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const [isOpen, setIsOpen] = useState(false);
  const [rate, setRate] = useState(terms?.rate ?? "");
  const [lastDay, setLastDay] = useState(terms?.lastDay ?? suggested?.lastDay ?? "");
  const formId = useId();
  const path = `/api/accounts/${accountId}/deposit-terms`;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      const typed = rate.trim() === "" ? null : typedFigure(rate, 6);
      if (typed === null && rate.trim() !== "") {
        return { text: texts.notAFigure, isError: true };
      }
      await send("POST", path, { rate: typed, lastDay });
      setIsOpen(false);
      return { text: texts.saved };
    });
  };
  const confirm = (suggestedDay: string) =>
    act(async () => {
      await send("POST", path, { rate: null, lastDay: suggestedDay });
      return { text: texts.saved };
    });
  const remove = () =>
    act(async () => {
      await send("DELETE", path);
      setIsOpen(false);
      return { text: texts.removed };
    });

  return (
    <section className="space-y-3">
      <h2 className={heading}>
        <Explained title={texts.title} closeLabel={m.common.close}>
          <p>{texts.hint}</p>
        </Explained>
      </h2>
      {terms && <DepositFigures terms={terms} messages={m} />}
      {!terms && suggested && (
        <DepositEnd
          accountId={accountId}
          end={suggested}
          isBusy={isBusy}
          onConfirm={() => confirm(suggested.lastDay)}
          messages={m}
        />
      )}
      {!terms && !suggested && <p className={hint}>{texts.empty}</p>}
      <button
        type="button"
        className={secondaryButton}
        aria-expanded={isOpen}
        aria-controls={isOpen ? formId : undefined}
        onClick={() => setIsOpen(!isOpen)}
      >
        {texts.change}
      </button>
      {isOpen && (
        <form id={formId} onSubmit={submit} className="space-y-4 rounded-md border border-rock-200 bg-surface p-4">
          <label className="block space-y-1 text-sm font-medium text-rock-900">
            <span className="block">{texts.lastDay}</span>
            <input
              type="date"
              className={`${field} sm:max-w-xs`}
              required
              min="1950-01-01"
              max="2199-12-31"
              value={lastDay}
              onChange={(event) => setLastDay(event.target.value)}
            />
          </label>
          <label className="block space-y-1 text-sm font-medium text-rock-900">
            <span className="block">{texts.rateField}</span>
            <input
              className={`${field} sm:max-w-xs`}
              inputMode="decimal"
              autoComplete="off"
              maxLength={10}
              value={rate}
              onChange={(event) => setRate(event.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-3">
            <button type="submit" className={primaryButton} disabled={isBusy}>
              {texts.save}
            </button>
            {isTyped && (
              <button type="button" className={secondaryButton} disabled={isBusy} onClick={remove}>
                {texts.remove}
              </button>
            )}
          </div>
        </form>
      )}
      <Notice {...outcome} />
    </section>
  );
}
