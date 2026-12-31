"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** What to tell after an action; `text` null for nothing. */
interface Outcome {
  text: string | null;
  isError?: boolean;
}

/** Runs one action at a time, says what came of it, and loads the page's data again. */
export function useAction(failed: string) {
  const router = useRouter();
  const [isBusy, setIsBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>({ text: null });

  async function act(action: () => Promise<Outcome>) {
    setIsBusy(true);
    setOutcome({ text: null });
    setOutcome(await action().catch((): Outcome => ({ text: failed, isError: true })));
    setIsBusy(false);
    router.refresh();
  }
  return { act: (action: () => Promise<Outcome>) => void act(action), isBusy, outcome };
}

/** The answer of one of Pica's routes; throws for anything but success. */
export async function send<T>(method: "POST" | "PATCH" | "DELETE", path: string, body?: object): Promise<T> {
  const response = await fetch(path, { method, body: body && JSON.stringify(body) });
  if (!response.ok) {
    throw new Error(String(response.status));
  }
  return (await response.json()) as T;
}
