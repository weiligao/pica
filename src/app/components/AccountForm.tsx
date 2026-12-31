"use client";

import { useState, type FormEvent } from "react";
import { ACCOUNT_TYPES, MAX_NAME_LENGTH, VISIBILITIES, type AccountDetails, type AccountType } from "@/lib/accounts";
import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { Notice } from "./Notice";
import { field, heading, hint, primaryButton } from "./styles";
import { send, useAction } from "./useAction";

const label = "block text-sm font-medium text-rock-900";
const choice = "flex min-h-11 items-center gap-3 text-sm text-rock-800";
const box = "size-5 shrink-0 accent-accent";

const isSameSet = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id));

/** What people can change about an account. Sends only what differs, so as not to undo what somebody else just changed. */
export function AccountForm({
  id,
  details,
  canSwitch,
  people,
  messages: m,
}: {
  id: string;
  details: AccountDetails;
  /** Whether this person may switch between shared and private. */
  canSwitch: boolean;
  people: { id: string; name: string }[];
  messages: Messages;
}) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  // What this person last saw or saved. Not `details`, which also brings what others change meanwhile.
  const [shown, setShown] = useState(details);
  const [wanted, setWanted] = useState(details);
  const set = (part: Partial<AccountDetails>) => setWanted((current) => ({ ...current, ...part }));
  const texts = m.accounts;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    act(async () => {
      if (wanted.holders.length === 0) {
        return { text: texts.noHolder, isError: true };
      }
      const typed = wanted.name?.trim() ?? "";
      const name = typed === "" ? null : typed;
      const { isVisible } = await send<{ isVisible: boolean }>("PATCH", `/api/accounts/${id}`, {
        ...(name !== shown.name && { name }),
        ...(wanted.type !== shown.type && { type: wanted.type }),
        ...(wanted.visibility !== shown.visibility && { visibility: wanted.visibility }),
        ...(!isSameSet(wanted.holders, shown.holders) && { holders: wanted.holders }),
      });
      if (!isVisible) {
        window.location.assign(localePath(m.locale, "/accounts"));
      }
      setShown({ ...wanted, name });
      return { text: texts.saved };
    });
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <h2 className={heading}>{texts.editTitle}</h2>
      <div className="space-y-1">
        <label htmlFor="name" className={label}>
          {texts.name}
        </label>
        <input
          id="name"
          className={field}
          value={wanted.name ?? ""}
          onChange={(event) => set({ name: event.target.value })}
          placeholder={m.accountTypes[wanted.type]}
          maxLength={MAX_NAME_LENGTH}
          autoComplete="off"
          aria-describedby="name-hint"
        />
        <p id="name-hint" className={hint}>
          {texts.nameHint}
        </p>
      </div>
      <div className="space-y-1">
        <label htmlFor="type" className={label}>
          {texts.type}
        </label>
        <select
          id="type"
          className={field}
          value={wanted.type}
          onChange={(event) => set({ type: event.target.value as AccountType })}
          aria-describedby="type-hint"
        >
          {ACCOUNT_TYPES.map((type) => (
            <option key={type} value={type}>
              {m.accountTypes[type]}
            </option>
          ))}
        </select>
        <p id="type-hint" className={hint}>
          {m.accountTypeHints[wanted.type]}
        </p>
      </div>
      <fieldset aria-describedby="holders-hint">
        <legend className={label}>{texts.holders}</legend>
        <p id="holders-hint" className={hint}>
          {texts.holdersHint}
        </p>
        {people.map((person) => (
          <label key={person.id} className={choice}>
            <input
              type="checkbox"
              className={box}
              checked={wanted.holders.includes(person.id)}
              onChange={(event) =>
                set({
                  holders: event.target.checked
                    ? [...wanted.holders, person.id]
                    : wanted.holders.filter((holder) => holder !== person.id),
                })
              }
            />
            <span className="min-w-0 break-words">{person.name}</span>
          </label>
        ))}
      </fieldset>
      <fieldset disabled={!canSwitch} aria-describedby={canSwitch ? undefined : "visibility-hint"}>
        <legend className={label}>{texts.visibility}</legend>
        {!canSwitch && (
          <p id="visibility-hint" className={hint}>
            {texts.onlyHolders}
          </p>
        )}
        {VISIBILITIES.map((visibility) => (
          <label key={visibility} className={`${choice} py-1.5`}>
            <input
              type="radio"
              name="visibility"
              className={box}
              checked={wanted.visibility === visibility}
              onChange={() => set({ visibility })}
            />
            <span>
              <span className="block font-medium">{texts[visibility]}</span>{" "}
              <span className="block text-rock-600">{texts[`${visibility}Hint`]}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <Notice {...outcome} />
      <button type="submit" className={primaryButton} disabled={isBusy}>
        {texts.save}
      </button>
    </form>
  );
}
