"use client";

import { useState, type FormEvent } from "react";
import { fill, type Messages } from "@/lib/i18n";
import { Notice } from "./Notice";
import { Select } from "./Select";
import { secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

const NONE = "none";

/** Assigns a payment, or all with its payee, to one of the family's properties. */
export function PaymentPropertyForm({
  payment: { id, text, payee, propertyId },
  properties,
  messages: m,
}: {
  payment: { id: string; text: string; payee: string | null; propertyId: string | null };
  properties: { id: string; name: string }[];
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const [wanted, setWanted] = useState(propertyId ?? NONE);
  const [isForPayee, setIsForPayee] = useState(payee !== null);
  const texts = m.propertyPayments;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      await send("PATCH", `/api/payments/${id}/property`, { property: wanted === NONE ? null : wanted, isForPayee });
      return {
        text: isForPayee && payee ? fill(m.categoryForm.savedForPayee, { payee }) : m.categoryForm.saved,
      };
    });
  };
  return (
    <form onSubmit={submit} className="mt-4 space-y-3">
      <label className="block space-y-1 font-medium text-rock-900">
        <span className="block">{m.properties.property}</span>
        <Select value={wanted} onChange={(event) => setWanted(event.target.value)}>
          <option value={NONE}>{texts.none}</option>
          {properties.map((property) => (
            <option key={property.id} value={property.id}>
              {property.name}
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
      <button
        type="submit"
        className={secondaryButton}
        aria-label={fill(texts.saveFor, { action: texts.save, text })}
        disabled={isBusy}
      >
        {texts.save}
      </button>
      <Notice {...outcome} />
    </form>
  );
}
