"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { secondaryButton } from "./styles";

/** Loads the page's data again. */
export function RefreshButton({ label }: { label: string }) {
  const router = useRouter();
  const [isBusy, start] = useTransition();
  return (
    <button
      type="button"
      className={secondaryButton}
      disabled={isBusy}
      onClick={() => {
        start(() => {
          router.refresh();
        });
      }}
    >
      {label}
    </button>
  );
}
