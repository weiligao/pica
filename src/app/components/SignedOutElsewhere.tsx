"use client";

import { useEffect } from "react";

const CHANNEL = "signed-out";

/** Tells Pica's other tabs in this browser. */
export function announceSignOut() {
  const channel = new BroadcastChannel(CHANNEL);
  channel.postMessage(null);
  channel.close();
}

/** Leaves a page with figures once somebody signs out in another tab, also what the browser would show on "Back". */
export function SignedOutElsewhere({ loginPath }: { loginPath: string }) {
  useEffect(() => {
    const channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = () => window.location.replace(loginPath);
    return () => channel.close();
  }, [loginPath]);
  return null;
}
