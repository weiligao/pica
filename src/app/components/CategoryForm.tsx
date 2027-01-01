"use client";

import { useId, useState, type FormEvent } from "react";
import { CATEGORIES, type Category } from "@/lib/categories";
import { fill, type Messages } from "@/lib/i18n";
import { Notice } from "./Notice";
import { Select } from "./Select";
import { secondaryButton, textLink } from "./styles";
import { send, useAction } from "./useAction";

/** A payment's category; a click on it opens the fields to change it. */
export function CategoryForm({
  payment: { id, text, payee, category },
  messages,
}: {
  payment: { id: string; text: string; payee: string | null; category: Category | null };
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(messages.auth.failed);
  const [isOpen, setIsOpen] = useState(false);
  const [wanted, setWanted] = useState<Category | null>(null);
  const [isForPayee, setIsForPayee] = useState(payee !== null);
  const formId = useId();
  const texts = messages.categoryForm;
  const name = category ? messages.categories[category] : texts.open;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      await send("PATCH", `/api/payments/${id}`, { category: wanted ?? category, isForPayee });
      return { text: isForPayee && payee ? fill(texts.savedForPayee, { payee }) : texts.saved };
    });
  };

  return (
    <>
      <button
        type="button"
        className={`${textLink} inline-flex min-h-6 cursor-pointer items-center text-left`}
        aria-label={`${name}: ${fill(texts.change, { text })}`}
        aria-expanded={isOpen}
        aria-controls={isOpen ? formId : undefined}
        onClick={() => setIsOpen(!isOpen)}
      >
        {name}
      </button>
      {isOpen && (
        <form id={formId} onSubmit={submit} className="mt-2 space-y-3">
          <label className="block space-y-1 font-medium text-rock-900">
            <span className="block">{texts.category}</span>
            <Select
              value={wanted ?? category ?? ""}
              onChange={(event) => setWanted(event.target.value as Category)}
              required
            >
              {category === null && (
                <option value="" disabled>
                  {texts.choose}
                </option>
              )}
              {CATEGORIES.map((key) => (
                <option key={key} value={key}>
                  {messages.categories[key]}
                </option>
              ))}
            </Select>
          </label>
          {payee && (
            <label className="flex min-h-6 items-start gap-2">
              <input
                type="checkbox"
                className="mt-0.5 size-5 shrink-0 accent-accent"
                checked={isForPayee}
                onChange={(event) => setIsForPayee(event.target.checked)}
              />
              <span className="min-w-0 break-words">{fill(texts.forPayee, { payee })}</span>
            </label>
          )}
          <button type="submit" className={secondaryButton} disabled={isBusy}>
            {texts.save}
          </button>
          <Notice {...outcome} />
        </form>
      )}
    </>
  );
}
