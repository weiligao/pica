"use client";

import { useState } from "react";
import type { Messages } from "@/lib/i18n";
import { Notice } from "./Notice";
import { Steady } from "./Steady";
import { secondaryButton } from "./styles";

/** Copies a text, and says so on the button, until there is another text. */
export function CopyButton({
  text,
  isDisabled = false,
  messages,
}: {
  text: string;
  isDisabled?: boolean;
  messages: Messages["copy"];
}) {
  const [copied, setCopied] = useState<string | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      setHasFailed(false);
    } catch {
      setHasFailed(true);
    }
  };
  return (
    <>
      <button type="button" className={secondaryButton} disabled={isDisabled} onClick={() => void copy()}>
        <span aria-live="polite">
          <Steady text={copied === text ? messages.done : messages.button} others={[messages.button, messages.done]} />
        </span>
      </button>
      <Notice isError text={hasFailed ? messages.failed : null} />
    </>
  );
}
