"use client";

import { useState } from "react";
import type { Messages } from "@/lib/i18n";
import { Notice } from "./Notice";
import { signIn } from "./passkeyFlow";
import { primaryButton } from "./styles";

export function SignInButton({ messages: m }: { messages: Messages }) {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setIsBusy(true);
    setError(null);
    const result = await signIn();
    if (result.ok) {
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Loads the page anew, as the browser is signed in now.
      window.location.assign("/");
      return;
    }
    // Signing in is never refused as such, so there is no text of its own for it.
    setError(result.failure === "refused" ? m.auth.failed : m.auth[result.failure]);
    setIsBusy(false);
  }

  return (
    <div className="space-y-4">
      <Notice isError text={error} />
      <button type="button" disabled={isBusy} className={primaryButton} onClick={() => void start()}>
        {m.login.button}
      </button>
    </div>
  );
}
