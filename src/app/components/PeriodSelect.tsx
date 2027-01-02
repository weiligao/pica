import type { Messages } from "@/lib/i18n";
import { Select } from "./Select";

/** Between which days: all, one year or, where the page has fields for them, two days. A list, as each year adds one. */
export function PeriodSelect({
  years,
  value,
  hasWhole = true,
  hasOwn = false,
  messages: { payments: texts },
  onChoose,
}: {
  years: string[];
  /** A year, "own", or "" for all. */
  value: string;
  hasWhole?: boolean;
  hasOwn?: boolean;
  messages: Messages;
  onChoose: (value: string) => void;
}) {
  return (
    <label className="block space-y-1">
      <span className="block text-sm font-medium text-rock-900">{texts.period}</span>
      <Select value={value} onChange={(event) => onChoose(event.target.value)}>
        {hasWhole && <option value="">{texts.wholePeriod}</option>}
        {years.map((year) => (
          <option key={year} value={year}>
            {year}
          </option>
        ))}
        {hasOwn && <option value="own">{texts.ownPeriod}</option>}
      </Select>
    </label>
  );
}
