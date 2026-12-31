import type { AccountType } from "@/lib/accounts";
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
  nav: {
    label: "Hauptmenü",
    home: "Übersicht",
    accounts: "Konten",
    group: "Familie",
    profile: "Profil",
  },
  home: {
    title: "Hallo {name}",
    intro:
      "Pica ist im Aufbau. Hier siehst du bald, wie viel Geld ihr habt, wofür ihr es ausgebt und was noch zu klären ist.",
    stepsTitle: "So wird es funktionieren",
    steps: [
      "Du legst Auszüge und Rechnungen in einen Ordner in deinem OneDrive.",
      "Claude liest sie einmal am Tag, gibt ihnen klare Namen und legt sie am richtigen Ort ab.",
      "Pica rechnet nach. Du schaust nur an, was auffällt.",
    ],
  },
  auth: {
    passkeyHint:
      "Statt eines Passworts nimmst du einen Passkey: Du bestätigst mit Fingerabdruck, Gesicht oder der PIN deines Geräts, dass du es bist.",
    name: "Dein Name",
    nameHint: "So sehen dich die anderen in deiner Familie, zum Beispiel «Mama» oder «Reto».",
    createPasskey: "Passkey erstellen",
    canceled: "Abgebrochen. Du kannst es noch einmal versuchen.",
    exists: "Auf diesem Gerät ist schon ein Passkey für dich.",
    tooMany: "Zu viele Versuche. Warte eine Minute und versuche es noch einmal.",
    failed: "Das hat nicht geklappt. Versuche es noch einmal.",
  },
  login: {
    title: "Anmelden",
    button: "Mit Passkey anmelden",
    recover: "Kein Passkey mehr? Mit dem Notfallcode anmelden",
    noAccount: "Noch nicht dabei? Bitte jemanden aus deiner Familie um einen Einladungslink.",
  },
  setup: {
    title: "Pica einrichten",
    intro: "Du bist die erste Person hier. Danach kannst du deine Familie einladen.",
    code: "Einrichtungscode",
    codeHint: "Er steht in den Einstellungen des Servers als SETUP_CODE.",
    refused: "Der Einrichtungscode stimmt nicht.",
  },
  join: {
    title: "Einladung zu Pica",
    intro: "Deine Familie schaut hier gemeinsam ihre Finanzen an. Wer dabei ist, sieht alle Konten.",
    operator: "Pica läuft privat. Wer es für euch betreibt, kann technisch alle Daten darin sehen.",
    refused: "Dieser Link gilt nicht mehr. Bitte um einen neuen.",
  },
  recover: {
    title: "Mit dem Notfallcode anmelden",
    intro:
      "Du erstellst damit einen neuen Passkey und bekommst einen neuen Notfallcode. Deine bisherigen Passkeys gelten dann nicht mehr, und du wirst überall abgemeldet.",
    code: "Notfallcode",
    codeHint: "20 Zeichen, zum Beispiel ABCD-EFGH-JKMN-PQRS-TVWX. Gross oder klein spielt keine Rolle.",
    refused: "Diesen Notfallcode gibt es nicht. Prüfe, ob du dich vertippt hast.",
    noCode: "Du hast ihn nicht mehr? Dann lass dich neu einladen.",
    back: "Zurück zur Anmeldung",
  },
  recoveryCode: {
    title: "Dein Notfallcode",
    text: "Schreib ihn auf und bewahre ihn an einem sicheren Ort auf. Damit kommst du wieder hinein, wenn du dein Gerät verlierst. Er wird nur jetzt gezeigt.",
    done: "Ich habe ihn aufgeschrieben",
  },
  copy: {
    button: "Kopieren",
    done: "Kopiert",
    failed: "Das Kopieren hat nicht geklappt. Markiere den Text und kopiere ihn von Hand.",
  },
  accounts: {
    title: "Konten",
    intro: "Alle Konten der Familie. Wer hier dabei ist, sieht sie alle.",
    empty: "Noch keine Konten. Sie erscheinen hier, sobald Auszüge importiert sind.",
    account: "Konto",
    back: "Alle Konten",
    editTitle: "Angaben",
    name: "Name",
    nameHint: "So heisst das Konto für alle. Ohne eigenen Namen steht hier die Art des Kontos.",
    type: "Art",
    holder: "Inhaber",
    holderHint: "Wem das Geld gehört. Zur Wahl stehen alle, die in Pica dabei sind.",
    holderOpen: "Noch offen",
    holderOpenTitle: "Inhaber noch offen",
    onlyOwner: "Nur {name} kann hier etwas ändern.",
    save: "Speichern",
    saved: "Gespeichert.",
  },
  profile: {
    title: "Profil",
    passkeysTitle: "Passkeys",
    passkeysHint:
      "Ein Passkey gehört zu einem Gerät oder zu deinem Passwort-Manager. Füge am besten einen zweiten hinzu, damit du auch hineinkommst, wenn ein Gerät fehlt. Hast du ein Gerät verloren, entferne seinen Passkey. Dabei wirst du auf allen anderen Geräten abgemeldet.",
    addHint: "Zuerst bestätigst du mit einem bisherigen Passkey, dass du es bist.",
    passkey: "Passkey vom {date}",
    remove: "Entfernen",
    removePasskey: "Passkey vom {date} entfernen",
    removed: "Passkey entfernt. Auf allen anderen Geräten bist du abgemeldet.",
    add: "Passkey hinzufügen",
    confirmed: "Bestätigt. Erstelle jetzt den neuen Passkey.",
    create: "Neuen Passkey erstellen",
    added: "Passkey hinzugefügt.",
    recoveryTitle: "Notfallcode",
    recoveryHint:
      "Hast du ihn verloren, erstelle einen neuen. Du bestätigst das mit deinem Passkey. Der alte Code gilt dann nicht mehr.",
    newRecoveryCode: "Neuen Notfallcode erstellen",
    signOutTitle: "Abmelden",
    signOutHint: "Hast du dich auf einem fremden Gerät angemeldet und es vergessen? Melde dich überall sonst ab.",
    signOut: "Abmelden",
    signOutOthers: "Überall sonst abmelden",
    signedOutOthers: "Du bist jetzt nur noch hier angemeldet.",
  },
  group: {
    title: "Familie",
    intro: "Alle hier sehen alle Konten.",
    onlyOwner: "Nur {name} kann jemanden einladen oder entfernen.",
    membersTitle: "Dabei",
    you: "{name} (du)",
    remove: "Entfernen",
    removeMember: "{name} entfernen",
    confirmRemove:
      "{name} aus Pica entfernen? {name} wird sofort abgemeldet und kommt nur mit einer neuen Einladung wieder hinein. Konten bleiben, ihr Inhaber ist dann wieder offen.",
    removed: "{name} ist nicht mehr dabei.",
    inviteTitle: "Jemanden einladen",
    inviteHint: "Der Link gilt 7 Tage und nur für eine Person. Schick ihn nur Leuten, die eure Finanzen sehen dürfen.",
    invite: "Einladungslink erstellen",
    linkTitle: "Einladungslink",
    linkText: "Schick ihn der Person direkt. Er wird nur jetzt gezeigt.",
    openTitle: "Offene Einladungen",
    openInvitation: "Gilt bis {date}",
    withdraw: "Zurückziehen",
    withdrawInvitation: "Einladung, die bis {date} gilt, zurückziehen",
    withdrawn: "Einladung zurückgezogen.",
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
  accountTypes: {
    everyday: "Privatkonto",
    savings: "Sparkonto",
    time_deposit: "Festgeld",
    card: "Kreditkarte",
    securities: "Wertschriftendepot",
    pension: "Vorsorgekonto",
    mortgage: "Hypothek",
    loan: "Kredit",
    other: "Konto",
  } satisfies Record<AccountType, string>,
  /** For who doesn't know the bank's word. */
  accountTypeHints: {
    everyday: "Für Lohn, Rechnungen und Einkäufe.",
    savings: "Für Geld, das du nicht jeden Tag brauchst.",
    time_deposit: "Geld, das für eine feste Zeit zu einem festen Zins angelegt ist.",
    card: "Käufe werden gesammelt und später auf einmal bezahlt.",
    securities: "Hier liegen Aktien, Fonds und Obligationen.",
    pension: "Geld fürs Alter, zum Beispiel die Säule 3a.",
    mortgage: "Ein Kredit für ein Haus oder eine Wohnung.",
    loan: "Geliehenes Geld, das zurückbezahlt wird.",
    other: "Wenn nichts anderes passt.",
  } satisfies Record<AccountType, string>,
  theme: {
    legend: "Darstellung",
    system: "Automatisch",
    light: "Hell",
    dark: "Dunkel",
  },
};

export type Messages = typeof de;
