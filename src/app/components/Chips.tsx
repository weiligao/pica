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
  onChoose: (id: string) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-sm font-medium text-rock-900">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {[{ id: "", name: all }, ...choices].map(({ id, name: shown }) => (
          <label
            key={id}
            className={`${chip} border-rock-300 bg-surface hover:bg-rock-100 has-checked:border-accent has-checked:bg-accent has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-glacier-600`}
          >
            <input
              type={isMultiple ? "checkbox" : "radio"}
              name={name}
              value={id}
              checked={values.includes(id)}
              onChange={() => onChoose(id)}
              className="sr-only"
            />
            <span className="min-w-0 break-words">{shown}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
