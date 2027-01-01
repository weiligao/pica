"use client";

import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";

const EVERY = 10_000;
/** The database sleeps when nobody asks, so a page left open stops asking. */
const QUIET = 30 * 60_000;

/** Loads the page's data again when a dry run has something new. Asks only while somebody can see the page. */
export function AutoRefresh({ version }: { version: string }) {
  const router = useRouter();
  const [isLoading, start] = useTransition();

  useEffect(() => {
    if (isLoading) {
      return;
    }
    let since = Date.now();
    const look = async () => {
      if (document.hidden || Date.now() - since > QUIET) {
        return;
      }
      // Offline or signed out: the next time may work, and the page itself says what is wrong.
      const response = await fetch("/api/dry-run").catch(() => null);
      if (response?.ok && ((await response.json()) as { version: string | null }).version !== version) {
        start(() => {
          router.refresh();
        });
      }
    };
    const again = () => {
      since = Date.now();
      void look();
    };
    const timer = setInterval(() => void look(), EVERY);
    document.addEventListener("visibilitychange", again);
    window.addEventListener("focus", again);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", again);
      window.removeEventListener("focus", again);
    };
  }, [version, isLoading, router]);

  return null;
}
