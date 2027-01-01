"use client";

import type { Messages } from "@/lib/i18n";
import { Confirm } from "./Confirm";
import { Notice } from "./Notice";
import { Steady } from "./Steady";
import { primaryButton, secondaryButton } from "./styles";
import { send, useAction } from "./useAction";

/** Starts the dry run, or ends it after asking. The page shows that it worked. */
export function DryRunSwitch({ isOn, messages: m }: { isOn: boolean; messages: Messages }) {
  const { act, isBusy, outcome } = useAction(m.auth.failed);
  const texts = m.dryRun;
  const change = () => {
    act(async () => {
      await send(isOn ? "DELETE" : "POST", "/api/dry-run");
      return { text: null };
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
            <Steady text={isOn ? texts.end : texts.start} others={[texts.end, texts.start]} />
          </button>
        )}
      />
      <Notice {...outcome} />
    </div>
  );
}
