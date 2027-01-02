"use client";

import { useState, type FormEvent } from "react";
import type { TotalCurrency } from "@/lib/currency";
import {
  areAgesPossible,
  isRetired,
  MAX_STATE_AGE,
  MIN_STATE_AGE,
  premiumFits,
  MAX_LAST_AGE,
  MAX_RETIREMENT_AGE,
  MIN_RETIREMENT_AGE,
  type RetirementPlan,
} from "@/lib/forecast";
import { fill, formatWhole, type Messages } from "@/lib/i18n";
import { toCents } from "@/lib/import/amounts";
import { parseAmount } from "@/lib/properties";
import { Confirm } from "./Confirm";
import { Explained } from "./Explained";
import { Notice } from "./Notice";
import { dangerButton, field, fieldLabel, hint, primaryButton } from "./styles";
import { send, useAction } from "./useAction";

const AGES = ["birthYear", "retirementAge", "lastAge"] as const;
const AMOUNTS = ["spending", "healthPremium", "saving", "otherIncome", "ahv", "germanPension", "paidPension"] as const;
const OPTIONAL: readonly Key[] = ["healthPremium", "ahv", "germanPension", "paidPension"];
/** From when on a state pension is paid. */
const START = { ahv: "ahvAge", germanPension: "germanPensionAge" } as const;
const startOf = (key: Key) => (key === "ahv" || key === "germanPension" ? START[key] : null);
type Key = (typeof AGES)[number] | (typeof AMOUNTS)[number] | "ahvAge" | "germanPensionAge";
/** As the route accepts them. */
const MAX_AMOUNT = BigInt(100_000_000);

/** What a person's forecast starts from. */
export function RetirementPlanForm({
  person,
  plan,
  suggestion,
  rent,
  currency,
  year,
  messages: m,
}: {
  person: { id: string; name: string };
  plan: RetirementPlan | null;
  /** Null if there is none in this currency. */
  suggestion: { spending: string; saving: string; months: number } | null;
  /** What is left of their rents a month, or null. */
  rent: string | null;
  currency: TotalCurrency;
  year: number;
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const texts = m.forecast;
  // Without any payment yet, nothing is known: 0 would look like a suggestion.
  const known = suggestion && suggestion.spending !== "0.00" ? suggestion : null;
  /** Without cents nobody typed. */
  const plain = (amount: string | null | undefined) => (amount ?? "").replace(/\.00$/, "");
  const [typed, setTyped] = useState<Record<Key, string>>({
    birthYear: plan ? String(plan.birthYear) : "",
    retirementAge: String(plan?.retirementAge ?? 65),
    lastAge: String(plan?.lastAge ?? 95),
    spending: plain((plan ?? known)?.spending),
    saving: plain((plan ?? known)?.saving),
    otherIncome: plain(plan?.otherIncome ?? rent ?? "0.00"),
    healthPremium: plain(plan?.healthPremium),
    ahv: plain(plan?.ahv),
    ahvAge: String(plan?.ahvAge ?? ""),
    germanPension: plain(plan?.germanPension),
    germanPensionAge: String(plan?.germanPensionAge ?? ""),
    paidPension: plain(plan?.paidPension),
  });
  const isPaid =
    /^\d{4}$/.test(typed.birthYear) &&
    isRetired({ birthYear: Number(typed.birthYear), retirementAge: Number(typed.retirementAge) }, year);
  /** Who is retired has nothing left to save, and who isn't gets no pension yet. */
  const unused = isPaid ? "saving" : "paidPension";
  const path = `/api/retirement/${person.id}`;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      const ages = {
        birthYear: Number(typed.birthYear),
        retirementAge: Number(typed.retirementAge),
        lastAge: Number(typed.lastAge),
      };
      if (!areAgesPossible(ages, year)) {
        return { text: texts.wrongAges, isError: true };
      }
      const amounts = AMOUNTS.map((key) => {
        if (key === unused) {
          return { key, amount: key === "saving" ? "0.00" : null, isEmpty: true };
        }
        const isEmpty = OPTIONAL.includes(key) && typed[key].trim() === "";
        return { key, amount: isEmpty ? null : parseAmount(typed[key]), isEmpty };
      });
      if (amounts.some(({ amount, isEmpty }) => !isEmpty && (amount === null || toCents(amount) > MAX_AMOUNT))) {
        return { text: texts.wrongAmount, isError: true };
      }
      const amountOf = (wanted: Key) => amounts.find(({ key }) => key === wanted)?.amount ?? null;
      if (!premiumFits({ spending: amountOf("spending") ?? "0.00", healthPremium: amountOf("healthPremium") })) {
        return { text: texts.wrongPremium, isError: true };
      }
      const start = (key: keyof typeof START) =>
        amountOf(key) === null || typed[START[key]] === "" ? null : Number(typed[START[key]]);
      await send("POST", path, {
        ...ages,
        ...{ currency, ahvAge: start("ahv"), germanPensionAge: start("germanPension") },
        ...Object.fromEntries(amounts.map(({ key, amount }) => [key, amount])),
      });
      return { text: texts.saved };
    });
  };
  const remove = () => {
    act(async () => {
      await send("DELETE", path);
      return { text: texts.removed };
    });
  };
  const input = (key: Key) => ({
    className: field,
    value: typed[key],
    onChange: (event: { target: { value: string } }) =>
      setTyped((current) => ({ ...current, [key]: event.target.value })),
    autoComplete: "off",
  });
  const limits = {
    birthYear: { min: 1900, max: year },
    retirementAge: { min: MIN_RETIREMENT_AGE, max: MAX_RETIREMENT_AGE },
    lastAge: { min: MIN_RETIREMENT_AGE, max: MAX_LAST_AGE },
  };
  const hints = {
    spending: [texts.spendingHint],
    healthPremium: [texts.healthPremiumHint, texts.optional],
    saving: [texts.savingHint],
    otherIncome: [texts.otherIncomeHint],
    ahv: [texts.ahvHint, texts.optional],
    germanPension: [texts.germanPensionHint, texts.optional],
    paidPension: [texts.paidPensionHint, texts.optional],
  };
  const suggested = (amount: string) =>
    known &&
    fill(known.months === 1 ? texts.suggestionOne : texts.suggestion, {
      months: String(known.months),
      amount: `${currency} ${formatWhole(amount, m)}`,
    });

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className={hint}>{texts.planIntro}</p>
      {AGES.map((key) => (
        <label key={key} className={fieldLabel}>
          <span className="block">{texts[key]}</span>
          <input type="number" inputMode="numeric" required {...limits[key]} {...input(key)} />
        </label>
      ))}
      {AMOUNTS.filter((key) => key !== unused).map((key) => {
        const start = typed[key].trim() === "" ? null : startOf(key);
        return (
          <div key={key} className={fieldLabel}>
            <Explained title={fill(texts[key], { currency })} titleId={`plan-${key}`} closeLabel={m.common.close}>
              {hints[key].map((text) => (
                <p key={text}>{text}</p>
              ))}
            </Explained>
            <input
              inputMode="decimal"
              maxLength={30}
              required={!OPTIONAL.includes(key)}
              aria-labelledby={`plan-${key}`}
              {...input(key)}
            />
            {known && (key === "spending" || key === "saving") && (
              <p className={`${hint} font-normal`}>{suggested(known[key])}</p>
            )}
            {rent !== null && key === "otherIncome" && (
              <p className={`${hint} font-normal`}>
                {fill(texts.rentSuggestion, { amount: `${currency} ${formatWhole(rent, m)}` })}
              </p>
            )}
            {start && (
              <label className={`${fieldLabel} pt-3`}>
                <span className="block">{texts[start]}</span>
                <input type="number" inputMode="numeric" min={MIN_STATE_AGE} max={MAX_STATE_AGE} {...input(start)} />
              </label>
            )}
          </div>
        );
      })}
      <Notice {...outcome} />
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={primaryButton} disabled={isBusy}>
          {texts.save}
        </button>
        {plan && (
          <Confirm
            question={{ ...texts.confirmRemove, title: fill(texts.confirmRemove.title, { name: person.name }) }}
            cancelLabel={m.common.cancel}
            onConfirm={remove}
            trigger={(ask) => (
              <button type="button" className={dangerButton} disabled={isBusy} onClick={ask}>
                {texts.remove}
              </button>
            )}
          />
        )}
      </div>
    </form>
  );
}
