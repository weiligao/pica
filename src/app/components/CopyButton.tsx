"use client";

import { useState } from "react";
import type { Messages } from "@/lib/i18n";
import { Notice } from "./Notice";
import { secondaryButton } from "./styles";

/** Copies a text, and says so. */
export function CopyButton({ text, messages }: { text: string; messages: Messages["copy"] }) {
  const [copied, setCopied] = useState<"done" | "failed" | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
  };
  return (
    <>
      <button type="button" className={secondaryButton} onClick={() => void copy()}>
        <span aria-live="polite">{copied === "done" ? messages.done : messages.button}</span>
      </button>
      <Notice isError text={copied === "failed" ? messages.failed : null} />
    </>
  );
}
