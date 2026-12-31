import type { Locale } from "./locale";

/**
 * Swiss Standard German UI text (de-CH: "ss", never "ß"). The source of truth for the
 * shape of every dictionary: another language must match `Messages`, so a missing string
 * fails the type check.
 */
export const de = {
  locale: "de" as Locale,
  intlLocale: "de-CH",
  meta: {
    title: "Pica",
    description: "Die Finanzen deiner Familie auf einen Blick.",
  },
  common: {
    skipToContent: "Zum Inhalt springen",
    opensInNewTab: "(öffnet neuen Tab)",
  },
  header: {
    tagline: "Die Finanzen deiner Familie auf einen Blick.",
    homeLinkLabel: "Pica, zur Startseite",
    backToHome: "Zurück zu Pica",
  },
  home: {
    title: "Pica ist im Aufbau",
    intro: "Hier siehst du bald, wie viel Geld ihr habt, wofür ihr es ausgebt und was noch zu klären ist.",
    stepsTitle: "So wird es funktionieren",
    steps: [
      "Du legst Auszüge und Rechnungen in einen Ordner in deinem OneDrive.",
      "Claude liest sie einmal am Tag, gibt ihnen klare Namen und legt sie am richtigen Ort ab.",
      "Pica rechnet nach. Du schaust nur an, was auffällt.",
    ],
  },
  footer: {
    privacy: "Datenschutz",
    legal: "Impressum",
    github: "GitHub",
    releaseNotes: "Versionshinweise",
  },
  notFound: {
    title: "Seite nicht gefunden",
    text: "Diese Seite gibt es nicht oder nicht mehr.",
  },
  serverError: {
    title: "Etwas ist schiefgelaufen",
    text: "Die Seite konnte nicht geladen werden.",
    retry: "Nochmals versuchen",
  },
  theme: {
    legend: "Darstellung",
    system: "Automatisch",
    light: "Hell",
    dark: "Dunkel",
  },
};

export type Messages = typeof de;
