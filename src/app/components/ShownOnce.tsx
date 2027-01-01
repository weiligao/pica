"use client";

import { useEffect, useRef } from "react";
import type { Messages } from "@/lib/i18n";
import { CopyButton } from "./CopyButton";
import { heading } from "./styles";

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
  useEffect(() => ref.current?.focus(), []);
  return (
    <section className="space-y-3 rounded-md border border-glacier-300 bg-glacier-50 p-4">
      <h2 ref={ref} tabIndex={-1} className={heading}>
        {title}
      </h2>
      <p className="text-sm text-rock-700">{text}</p>
      <p className="font-mono text-base break-all text-rock-900 select-all">{secret}</p>
      <CopyButton text={secret} messages={messages} />
    </section>
  );
}
