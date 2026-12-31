import type { Metadata } from "next";
import { ContentPage } from "@/app/components/ContentPage";
import { ExternalLink } from "@/app/components/ExternalLink";
import { pageLocale } from "@/app/page-locale";
import { getMessages } from "@/lib/i18n";

// A legal text in German only, like Gipfelfenster's: written here, not in the UI dictionary.

export const metadata: Metadata = { title: "Datenschutz" };

export default async function PrivacyPage() {
  const messages = getMessages(await pageLocale());
  return (
    <ContentPage messages={messages} title="Datenschutz" updated="Stand: Dezember 2026">
      <section>
        <h2>Überblick</h2>
        <p>
          Eine Person betreibt diese Installation von Pica privat für die eigene Familie und bietet sie niemand anderem
          an. Pica ist im Aufbau und speichert noch keine Finanzdaten.
        </p>
      </section>

      <section>
        <h2>Dein Profil</h2>
        <p>Pica speichert über dich:</p>
        <ul>
          <li>den Namen, den du angibst, und zu welcher Gruppe du gehörst. Die anderen in der Gruppe sehen beides</li>
          <li>
            den öffentlichen Teil deiner Passkeys und wann du sie erstellt hast. Fingerabdruck, Gesicht und PIN bleiben
            auf deinem Gerät
          </li>
          <li>wo du angemeldet bist, bis 30 Tage nach dem letzten Besuch oder bis du dich abmeldest</li>
          <li>
            deinen Notfallcode und offene Einladungen, beide nur als Prüfwert, aus dem sie sich nicht ablesen lassen
          </li>
        </ul>
        <p>
          Gegen Missbrauch zählt Pica Anmeldeversuche pro Internetadresse. Die Adresse wird dafür unkenntlich gemacht
          und nach einer Minute nicht mehr verwendet. Dein Profil löscht auf Wunsch, wer diese Installation betreibt.
        </p>
      </section>

      <section>
        <h2>Import von Dokumenten</h2>
        <p>
          Der Import wird erst mit erfundenen Dokumenten erprobt. Claude von{" "}
          <ExternalLink href="https://www.anthropic.com">Anthropic</ExternalLink> (USA) liest ein Dokument und schickt
          es an Pica. Pica vergleicht die Beträge und behält das Dokument nur im Arbeitsspeicher, bis die Antwort
          verschickt ist. Gespeichert wird nichts.
        </p>
      </section>

      <section>
        <h2>In deinem Browser</h2>
        <p>
          Wählst du unter «Darstellung» «Hell» oder «Dunkel», merkt sich das dein Browser (localStorage, «theme»).
          «Automatisch» löscht den Eintrag. Er wird nie übertragen. Pica misst keine Nutzung und setzt nur zwei Cookies,
          die es zum Anmelden braucht: «__Host-session» hält dich angemeldet, «__Host-passkey» gilt fünf Minuten.
        </p>
      </section>

      <section>
        <h2>Hosting</h2>
        <p>
          Pica läuft bei <ExternalLink href="https://vercel.com">Vercel Inc.</ExternalLink> (USA). Vercel erfasst bei
          jedem Abruf Logdaten: IP-Adresse, Browsertyp, aufgerufene Adresse, Datum und Uhrzeit. Es gilt die{" "}
          <ExternalLink href="https://vercel.com/legal/privacy-policy">Datenschutzerklärung von Vercel</ExternalLink>.
        </p>
        <p>
          Die Datenbank liegt bei <ExternalLink href="https://neon.com">Neon</ExternalLink> in Frankfurt. Gelöschtes
          lässt sich dort noch bis zu 6 Stunden lang wiederherstellen.
        </p>
      </section>
    </ContentPage>
  );
}
