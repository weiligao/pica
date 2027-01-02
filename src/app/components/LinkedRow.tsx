"use client";

import { useSyncExternalStore, type ReactNode } from "react";

const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};

/** A row that a link can lead to, which then stands out. Not with `:target`, as Next changes pages without it. */
export function LinkedRow({ id, className, children }: { id: string; className: string; children: ReactNode }) {
  const isLinked = useSyncExternalStore(
    subscribe,
    () => window.location.hash === `#${id}`,
    () => false,
  );
  return (
    <li
      id={id}
      aria-current={isLinked || undefined}
      className={`${className} scroll-mt-4 aria-[current=true]:bg-glacier-50`}
    >
      {children}
    </li>
  );
}
