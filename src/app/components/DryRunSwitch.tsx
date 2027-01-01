"use client";

import type { Messages } from "@/lib/i18n";
import { Notice } from "./Notice";
import { primaryButton, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

/** Starts the dry run, or ends it after asking. */
export function DryRunSwitch({ isOn, messages: m }: { isOn: boolean; messages: Messages }) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const texts = m.dryRun;
  const change = () => {
    if (!isOn || window.confirm(texts.confirmEnd)) {
      act(async () => {
        await send(isOn ? "DELETE" : "POST", "/api/dry-run");
        return { text: isOn ? texts.ended : texts.started };
      });
    }
  };
  return (
    <div className="space-y-3">
      <button type="button" className={isOn ? secondaryButton : primaryButton} disabled={isBusy} onClick={change}>
        {isOn ? texts.end : texts.start}
      </button>
      <Notice {...outcome} />
    </div>
  );
}
