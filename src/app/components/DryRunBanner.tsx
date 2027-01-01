import type { Messages } from "@/lib/i18n";
import { DryRunBadge } from "./DryRunBadge";

/** Says on every page about imports that none is real for now. */
export const DryRunBanner = ({ messages }: { messages: Messages }) => (
  <p className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-sun bg-surface px-4 py-3 text-sm text-rock-800">
    <DryRunBadge isOn text={messages.dryRun.banner} messages={messages} />
    {messages.dryRun.nothingImported}
  </p>
);
