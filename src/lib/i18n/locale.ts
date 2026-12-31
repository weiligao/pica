/**
 * The languages of the pages and their addresses. German has none in the address ("/legal"), others come first
 * ("/en/legal"). The pages are all in src/app/[lang]/; next.config.ts serves the German ones from there.
 */

/** Every language Pica is prepared for. */
export type Locale = "de" | "en";

export const DEFAULT_LOCALE = "de" satisfies Locale;

/** The languages with pages; any other answers 404. A new one also needs its dictionary in index.ts. */
export const PUBLIC_LOCALES: readonly Locale[] = ["de"];

export const findLocale = (value: string | null | undefined, locales = PUBLIC_LOCALES): Locale | undefined =>
  locales.find((locale) => locale === value);

/** The address of `path` (German, e.g. "/legal") in a language. */
export function localePath(locale: Locale, path: string): string {
  if (locale === DEFAULT_LOCALE) {
    return path;
  }
  return `/${locale}${path.replace(/^\/(?=$|[?#])/, "")}`;
}
