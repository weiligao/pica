"use client";

import { useState, type ReactNode } from "react";
import { categoryChoices } from "@/lib/category-text";
import type { Category } from "@/lib/categories";
import { fill, type Messages } from "@/lib/i18n";
import { ChoiceForm } from "./ChoiceForm";
import { send } from "./useAction";

/** A payment's category; a click on it opens the fields to change it. */
export function CategoryForm({
  payment: { id, text, payee, category },
  messages,
  below,
}: {
  payment: { id: string; text: string; payee: string | null; category: Category | null };
  messages: Messages;
  below?: ReactNode;
}) {
  const [isForPayee, setIsForPayee] = useState(payee !== null);
  const texts = messages.categoryForm;
  return (
    <ChoiceForm
      value={category}
      groups={categoryChoices(messages)}
      label={texts.category}
      open={texts.open}
      change={fill(texts.change, { text })}
      save={async (wanted) => {
        await send("PATCH", `/api/payments/${id}`, { category: wanted, isForPayee });
        return isForPayee && payee ? fill(texts.savedForPayee, { payee }) : texts.saved;
      }}
      messages={messages}
      below={below}
    >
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
    </ChoiceForm>
  );
}
