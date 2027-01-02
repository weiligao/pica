"use client";

import { createContext, use, type ReactNode } from "react";
import type { Messages } from "@/lib/i18n";
import { en } from "@/lib/i18n/en";

const MessagesContext = createContext<Messages>(en);

/** Gives the page's texts to components in the browser that nobody can pass them to. */
export function LocaleProvider({ messages, children }: { messages: Messages; children: ReactNode }) {
  return <MessagesContext value={messages}>{children}</MessagesContext>;
}

/** The texts in the page's language; `locale` in them is the language itself. */
export function useMessages(): Messages {
  return use(MessagesContext);
}
