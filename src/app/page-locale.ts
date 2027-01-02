import { notFound } from "next/navigation";
import { lang } from "next/root-params";
import { DEFAULT_LOCALE, findLocale, type Locale } from "@/lib/i18n/locale";

/** The language of the page being rendered. An address whose first part is none, such as "/nothing-here", isn't found. */
export async function pageLocale(): Promise<Locale> {
  return findLocale(await lang()) ?? notFound();
}

/** For what is also around a page that isn't found: the default language, as such an address leads to none. */
export async function frameLocale(): Promise<Locale> {
  return findLocale(await lang()) ?? DEFAULT_LOCALE;
}
