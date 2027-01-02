/**
 * The languages of the pages. No address names one: each person reads the same address in their own language. That is
 * the one they chose on `/profile`, kept in a cookie, or else their browser's. The pages are in src/app/[lang]/, and
 * next.config.ts serves the right ones.
 */
export const LOCALES = ["en", "zh", "de"] as const;

export type Locale = (typeof LOCALES)[number];

/** For whoever's browser asks for none of them. */
export const DEFAULT_LOCALE: Locale = "en";

/** What the person chose. */
export const LOCALE_COOKIE = "language";

/** Each in itself, so that whoever reads it finds it. */
export const LOCALE_NAMES: Record<Locale, string> = { en: "English", zh: "简体中文", de: "Deutsch" };

export const findLocale = (value: string | null | undefined): Locale | undefined =>
  LOCALES.find((locale) => locale === value);
