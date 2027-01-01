import type { Messages } from "@/lib/i18n";

/** Says on every page about imports that none is real for now. */
export const DryRunBanner = ({ messages }: { messages: Messages }) => (
  <p className="mb-6 rounded-md border border-alert bg-surface px-4 py-3 text-sm text-alert">
    {messages.dryRun.banner}
  </p>
);
