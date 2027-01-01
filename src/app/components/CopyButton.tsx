"use client";

import { useState } from "react";
import type { Messages } from "@/lib/i18n";
import { Notice } from "./Notice";
import { secondaryButton } from "./styles";

/** Copies a text, and says so: on the button, or below it with what to do next. */
export function CopyButton({ text, next, messages }: { text: string; next?: string; messages: Messages["copy"] }) {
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
        <span aria-live="polite">{copied === "done" && !next ? messages.done : messages.button}</span>
      </button>
      <Notice
        isError={copied === "failed"}
        text={{ failed: messages.failed, done: next ?? null, none: null }[copied ?? "none"]}
      />
    </>
  );
}
