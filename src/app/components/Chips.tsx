"use client";

import { useState } from "react";
import { fill, type Messages } from "@/lib/i18n";
import { textLink } from "./styles";

export interface Choice {
  id: string;
  name: string;
}

export const chip =
  "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium text-rock-800";

/** One choice, or several. None is marked if something else is set, such as a day for a year. */
export function Chips({
  name,
  label,
  all,
  choices,
  values,
  isMultiple = false,
  few = choices.map(({ id }) => id),
  messages: m,
  onChoose,
}: {
  name: string;
  label: string;
  /** For no filter. */
  all: string;
  choices: Choice[];
  /** Those chosen, or `[""]` for all. */
  values: string[];
  isMultiple?: boolean;
  /** Those a narrow screen shows, with what is chosen, until somebody asks for the rest. Left out: all. */
  few?: string[];
  messages: Messages;
  onChoose: (id: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  /** They stay in sight, as the focus is on them. */
  const [touched, setTouched] = useState<string[]>([]);
  const hidden = choices.map(({ id }) => id).filter((id) => ![...few, ...values, ...touched].includes(id));
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-sm font-medium text-rock-900">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {[{ id: "", name: all }, ...choices].map(({ id, name: shown }) => (
          <label
            key={id}
            className={`${chip} border-rock-300 bg-surface hover:bg-rock-100 has-checked:border-accent has-checked:bg-accent has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-glacier-600 ${!isOpen && hidden.includes(id) ? "max-sm:hidden" : ""}`}
          >
            <input
              type={isMultiple ? "checkbox" : "radio"}
              name={name}
              value={id}
              checked={values.includes(id)}
              onChange={() => {
                setTouched([...touched, id]);
                onChoose(id);
              }}
              className="sr-only"
            />
            <span className="min-w-0 break-words">{shown}</span>
          </label>
        ))}
        {hidden.length > 0 && (
          <button
            type="button"
            aria-expanded={isOpen}
            className={`${textLink} min-h-9 cursor-pointer px-1 sm:hidden`}
            onClick={() => setIsOpen(!isOpen)}
          >
            {isOpen ? m.payments.fewer : fill(m.payments.others, { count: String(hidden.length) })}
          </button>
        )}
      </div>
    </fieldset>
  );
}
