"use client";

import { useState, type FormEvent } from "react";
import { fill, type Messages } from "@/lib/i18n";
import { parseAmount } from "@/lib/properties";
import { Notice } from "./Notice";
import { Select } from "./Select";
import { field, fieldLabel, hint, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

const NONE = "none";
const SEVERAL = "several";

/** Assigns a payment, or all with its payee, to one of the family's properties, or divides it among several. */
export function PaymentPropertyForm({
  payment: { id, text, payee, chosen },
  properties,
  messages: m,
}: {
  payment: {
    id: string;
    text: string;
    payee: string | null;
    chosen: { propertyId: string; weight: string; amount: string }[];
  };
  properties: { id: string; name: string }[];
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const [wanted, setWanted] = useState(chosen.length > 1 ? SEVERAL : (chosen[0]?.propertyId ?? NONE));
  const [typed, setTyped] = useState<Record<string, string>>(() =>
    chosen.length > 1 ? Object.fromEntries(chosen.map(({ propertyId, weight }) => [propertyId, weight])) : {},
  );
  const [isForPayee, setIsForPayee] = useState(payee !== null);
  const texts = m.propertyPayments;

  /** Null if something typed is no amount, or there is only one. */
  const partsTyped = () => {
    const filled = properties.flatMap((property) => {
      const value = typed[property.id]?.trim();
      return value ? [{ propertyId: property.id, weight: parseAmount(value) }] : [];
    });
    const parts = filled.flatMap(({ propertyId, weight }) =>
      weight === null || weight === "0.00" ? [] : [{ propertyId, weight }],
    );
    return parts.length < filled.length || parts.length < 2 ? null : parts;
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      const one = wanted === NONE ? [] : [{ propertyId: wanted, weight: "1.00" }];
      const parts = wanted === SEVERAL ? partsTyped() : one;
      if (!parts) {
        return { text: texts.partsWrong, isError: true };
      }
      await send("PATCH", `/api/payments/${id}/property`, { parts, isForPayee });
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
          {properties.length > 1 && <option value={SEVERAL}>{texts.several}</option>}
        </Select>
      </label>
      {wanted === SEVERAL && (
        <>
          <p className={hint}>{texts.severalHint}</p>
          {properties.map((property) => (
            <label key={property.id} className={fieldLabel}>
              <span className="block break-words">{fill(texts.partFor, { name: property.name })}</span>
              <input
                className={field}
                value={typed[property.id] ?? ""}
                onChange={(event) => setTyped({ ...typed, [property.id]: event.target.value })}
                inputMode="decimal"
                maxLength={30}
                autoComplete="off"
              />
            </label>
          ))}
        </>
      )}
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
