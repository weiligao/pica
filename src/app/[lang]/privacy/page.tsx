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
          an. Pica ist im Aufbau und speichert noch keine Angaben über dich.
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
          «Automatisch» löscht den Eintrag. Er wird nie übertragen. Pica setzt keine Cookies und misst keine Nutzung.
        </p>
      </section>

      <section>
        <h2>Hosting</h2>
        <p>
          Pica läuft bei <ExternalLink href="https://vercel.com">Vercel Inc.</ExternalLink> (USA). Vercel erfasst bei
          jedem Abruf Logdaten: IP-Adresse, Browsertyp, aufgerufene Adresse, Datum und Uhrzeit. Es gilt die{" "}
          <ExternalLink href="https://vercel.com/legal/privacy-policy">Datenschutzerklärung von Vercel</ExternalLink>.
        </p>
      </section>
    </ContentPage>
  );
}
