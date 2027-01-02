"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import type { Messages } from "@/lib/i18n";
import { Notice } from "./Notice";
import { Select } from "./Select";
import { secondaryButton, textLink } from "./styles";
import { useAction } from "./useAction";

/** Shows what was chosen; a click on it opens the fields to change it. */
export function ChoiceForm<Key extends string>({
  value,
  groups,
  label,
  open,
  change,
  save,
  messages,
  children,
  below,
}: {
  value: Key | null;
  /** Every choice with its name, in the order to show them. A name for a group is only needed if there are several. */
  groups: { name?: string; choices: [Key, string][] }[];
  label: string;
  /** What to show while nothing is chosen. */
  open?: string;
  /** What a click does, for screen readers. */
  change: string;
  /** Returns what to tell. */
  save: (wanted: Key) => Promise<string>;
  messages: Messages;
  children?: ReactNode;
  /** More to change, below the form. */
  below?: ReactNode;
}) {
  const { act, isBusy, outcome } = useAction(messages.auth.failed);
  const [isOpen, setIsOpen] = useState(false);
  const [wanted, setWanted] = useState<Key | null>(null);
  const formId = useId();
  const texts = messages.choiceForm;
  const name = groups.flatMap(({ choices }) => choices).find(([key]) => key === value)?.[1] ?? open;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const chosen = wanted ?? value;
    // Never null here: the field is required.
    if (chosen !== null) {
      act(async () => ({ text: await save(chosen) }));
    }
  };

  return (
    <>
      <button
        type="button"
        className={`${textLink} inline-flex min-h-6 cursor-pointer items-center text-left`}
        aria-label={`${name}: ${change}`}
        aria-expanded={isOpen}
        aria-controls={isOpen ? formId : undefined}
        onClick={() => setIsOpen(!isOpen)}
      >
        {name}
      </button>
      {isOpen && (
        <div id={formId}>
          <form onSubmit={submit} className="mt-2 space-y-3">
            <label className="block space-y-1 font-medium text-rock-900">
              <span className="block">{label}</span>
              <Select value={wanted ?? value ?? ""} onChange={(event) => setWanted(event.target.value as Key)} required>
                {value === null && (
                  <option value="" disabled>
                    {texts.choose}
                  </option>
                )}
                {groups.map(({ name: group, choices }) => {
                  const options = choices.map(([key, text]) => (
                    <option key={key} value={key}>
                      {text}
                    </option>
                  ));
                  return group ? (
                    <optgroup key={group} label={group}>
                      {options}
                    </optgroup>
                  ) : (
                    options
                  );
                })}
              </Select>
            </label>
            {children}
            <button type="submit" className={secondaryButton} disabled={isBusy}>
              {texts.save}
            </button>
            <Notice {...outcome} />
          </form>
          {below}
        </div>
      )}
    </>
  );
}
