import type { Metadata } from "next";
import { appUrl } from "@/lib/app-url";
import { getMessages } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/locale";

/** The root layout's metadata. An installation is private: next.config.ts also sends `noindex` with every answer. */
export function siteMetadata(locale: Locale): Metadata {
  const { title, description } = getMessages(locale).meta;
  return {
    metadataBase: new URL(appUrl()),
    title: { default: title, template: `%s — ${title}` },
    description,
    authors: [{ name: "Weili Gao", url: "https://github.com/weiligao" }],
    robots: { index: false, follow: false },
  };
}
