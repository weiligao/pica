"use client";

import type { Messages } from "@/lib/i18n";
import { Confirm } from "./Confirm";
import { Notice } from "./Notice";
import { primaryButton, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

/** Starts the dry run, or ends it after asking. */
export function DryRunSwitch({ isOn, messages: m }: { isOn: boolean; messages: Messages }) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const texts = m.dryRun;
  const change = () => {
    act(async () => {
      await send(isOn ? "DELETE" : "POST", "/api/dry-run");
      return { text: isOn ? texts.ended : texts.started };
    });
  };
  return (
    <div className="space-y-3">
      <Confirm
        question={{ ...texts.confirmEnd, action: texts.end }}
        cancelLabel={m.common.cancel}
        onConfirm={change}
        trigger={(ask) => (
          <button
            type="button"
            className={isOn ? secondaryButton : primaryButton}
            disabled={isBusy}
            onClick={isOn ? ask : change}
          >
            {isOn ? texts.end : texts.start}
          </button>
        )}
      />
      <Notice {...outcome} />
    </div>
  );
}
