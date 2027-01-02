import type { Choice } from "./Chips";
import { ChevronDown } from "./ChevronDown";

export interface ChoiceGroup {
  /** Null for what belongs to no group. */
  name: string | null;
  choices: Choice[];
}

/** Several of many choices, in groups. Closed, it is one line that says what is chosen, however many there are. */
export function CheckList({
  name,
  label,
  all,
  some,
  groups,
  values,
  onChoose,
}: {
  name: string;
  label: string;
  /** For no filter. */
  all: string;
  /** Such as "3 gewählt", for more than one. */
  some: string;
  groups: ChoiceGroup[];
  values: string[];
  /** With "" for all. */
  onChoose: (id: string) => void;
}) {
  const only = values.length === 1 ? groups.flatMap(({ choices }) => choices).find(({ id }) => id === values[0]) : null;
  const check = (id: string, text: string, isChecked: boolean) => (
    <label key={id} className="flex min-h-9 cursor-pointer items-center gap-2 text-sm text-rock-800">
      <input
        type="checkbox"
        name={name}
        value={id}
        checked={isChecked}
        onChange={() => onChoose(id)}
        className="size-5 shrink-0 accent-accent"
      />
      <span className="min-w-0 break-words">{text}</span>
    </label>
  );
  return (
    <details className="group/list rounded-md border border-rock-300 bg-surface">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 px-3 py-2 text-sm hover:bg-rock-100 [&::-webkit-details-marker]:hidden">
        <span className="font-medium text-rock-900">{label}</span>{" "}
        <span className="min-w-0 flex-1 text-right break-words text-rock-700">
          {values.length === 0 ? all : (only?.name ?? some)}
        </span>
        <ChevronDown className="shrink-0 text-rock-600 group-open/list:rotate-180" />
      </summary>
      <div role="group" aria-label={label} className="space-y-3 border-t border-rock-200 px-3 py-3">
        {check("", all, values.length === 0)}
        {groups.map(({ name: group, choices }, i) => (
          <fieldset key={group ?? i} className="min-w-0">
            {group && <legend className="text-sm font-semibold text-rock-900">{group}</legend>}
            <div className="grid gap-x-6 sm:grid-cols-2">
              {choices.map(({ id, name: text }) => check(id, text, values.includes(id)))}
            </div>
          </fieldset>
        ))}
      </div>
    </details>
  );
}
