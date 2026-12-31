"use client";

import { useEffect, useRef, useState } from "react";
import type { Messages } from "@/lib/i18n";
import { Notice } from "./Notice";
import { heading, secondaryButton } from "./styles";

/** A code or link that is shown only now, with a button to copy it. Takes the focus, so that nobody misses it. */
export function ShownOnce({
  title,
  text,
  secret,
  messages,
}: {
  title: string;
  text: string;
  secret: string;
  messages: Messages["copy"];
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  const [copied, setCopied] = useState<"done" | "failed" | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(secret);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
  };
  useEffect(() => ref.current?.focus(), []);
  return (
    <section className="space-y-3 rounded-md border border-glacier-300 bg-glacier-50 p-4">
      <h2 ref={ref} tabIndex={-1} className={heading}>
        {title}
      </h2>
      <p className="text-sm text-rock-700">{text}</p>
      <p className="font-mono text-base break-all text-rock-900 select-all">{secret}</p>
      <button type="button" className={secondaryButton} onClick={() => void copy()}>
        <span aria-live="polite">{copied === "done" ? messages.done : messages.button}</span>
      </button>
      <Notice isError text={copied === "failed" ? messages.failed : null} />
    </section>
  );
}
