"use client";

import { useState, type FormEvent } from "react";
import { fill, type Messages } from "@/lib/i18n";
import { LIMIT_NAMES, LIMITS, limitsWith, SUSPICIONS, type LimitName, type Limits } from "@/lib/suspicious";
import { Explained } from "./Explained";
import { Notice } from "./Notice";
import { field, heading, hint, list, primaryButton, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

const asTyped = (limits: Limits) =>
  Object.fromEntries(LIMIT_NAMES.map((name) => [name, String(limits[name])])) as Record<LimitName, string>;

/** Every rule for payments that stand out, with its limits to change. */
export function SuspicionRules({ limits, messages: m }: { limits: Limits; messages: Messages }) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const [typed, setTyped] = useState(asTyped(limits));
  const texts = m.suspicionRules;

  const save = (wanted: Limits, text: string) =>
    act(async () => {
      await send("PATCH", "/api/suspicion-limits", wanted);
      setTyped(asTyped(wanted));
      return { text };
    });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save(limitsWith(Object.fromEntries(LIMIT_NAMES.map((name) => [name, Number(typed[name])]))), texts.saved);
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <ul className={list}>
        {SUSPICIONS.map((rule) => (
          <li key={rule} className="p-4">
            <div role="group" aria-labelledby={`${rule}-title`} className="space-y-3">
              <div className="space-y-1">
                <h3 className={heading}>
                  <Explained title={texts.rules[rule].title} titleId={`${rule}-title`} closeLabel={m.common.close}>
                    <p>{texts.rules[rule].more}</p>
                  </Explained>
                </h3>
                <p className="text-sm text-rock-800">{texts.rules[rule].text}</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {LIMIT_NAMES.filter((name) => LIMITS[name].rule === rule).map((name) => (
                  <div key={name} className="space-y-1">
                    <label htmlFor={name} className="block text-sm font-medium text-rock-900">
                      {texts.limits[name]}
                    </label>
                    <div className="flex items-center gap-3">
                      <input
                        id={name}
                        type="number"
                        inputMode="numeric"
                        required
                        min={LIMITS[name].min}
                        max={LIMITS[name].max}
                        step={1}
                        className={`${field} max-w-32`}
                        value={typed[name]}
                        onChange={(event) => setTyped((current) => ({ ...current, [name]: event.target.value }))}
                        aria-describedby={`${name}-usual`}
                      />
                      <span id={`${name}-usual`} className={hint}>
                        {fill(texts.usual, { value: String(LIMITS[name].usual) })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={primaryButton} disabled={isBusy}>
          {texts.save}
        </button>
        {LIMIT_NAMES.some((name) => limits[name] !== LIMITS[name].usual) && (
          <button
            type="button"
            className={secondaryButton}
            disabled={isBusy}
            onClick={() => save(limitsWith(), texts.resetSaved)}
          >
            {texts.reset}
          </button>
        )}
      </div>
      <Notice {...outcome} />
    </form>
  );
}
