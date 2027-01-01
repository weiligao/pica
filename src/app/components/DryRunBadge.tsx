import type { Messages } from "@/lib/i18n";

/** Whether a dry run is on. Night on sun, the logo's colors, is readable in light and dark mode. */
export const DryRunBadge = ({ isOn, text, messages }: { isOn: boolean; text?: string; messages: Messages }) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${isOn ? "bg-sun text-night" : "bg-rock-200 text-rock-700"}`}
  >
    <span aria-hidden="true" className={`size-2 rounded-full ${isOn ? "bg-night" : "bg-rock-500"}`} />
    {text ?? (isOn ? messages.dryRun.active : messages.dryRun.inactive)}
  </span>
);
