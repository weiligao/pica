import type { Metadata } from "next";
import { ContentPage } from "@/app/components/ContentPage";
import { ExternalLink } from "@/app/components/ExternalLink";
import { pageLocale } from "@/app/page-locale";
import { getMessages } from "@/lib/i18n";
import { REPO } from "@/lib/repo";

// A legal text in German only, like Gipfelfenster's: written here, not in the UI dictionary.

export const metadata: Metadata = { title: "Impressum" };

export default async function LegalPage() {
  const messages = getMessages(await pageLocale());
  // Whoever hosts Pica decides whether to be named here.
  const operator = process.env.OPERATOR_NAME;
  return (
    <ContentPage messages={messages} title="Impressum" updated="Stand: Dezember 2026">
      <section>
        <h2>Private Nutzung</h2>
        <p>
          {operator ? `Diese Installation von Pica betreibt ${operator}` : "Diese Installation von Pica wird privat"}
          {operator ? " privat für die eigene Familie." : " für die eigene Familie betrieben."} Sie wird niemand anderem
          angeboten. Wer sie betreibt, kann technisch alle Daten darin sehen.
        </p>
      </section>

      <section>
        <h2>Keine Finanzberatung</h2>
        <p>
          Pica stellt Angaben aus deinen Dokumenten zusammen und kann sich irren. Massgebend sind die Originale. Pica
          gibt keine Anlage-, Steuer- oder Rechtsberatung.
        </p>
      </section>

      <section>
        <h2>Quellcode und Lizenz</h2>
        <p>
          Quellcode: <ExternalLink href={REPO}>github.com/weiligao/pica</ExternalLink>, unter der{" "}
          <ExternalLink href={`${REPO}/blob/main/LICENSE`}>MIT-Lizenz</ExternalLink>, ohne jede Gewährleistung.
        </p>
      </section>

      <section>
        <h2>Kontakt</h2>
        <p>
          Fragen zu deinen Daten beantwortet, wer diese Installation betreibt. Fehler im Programm meldest du im{" "}
          <ExternalLink href={`${REPO}/issues`}>GitHub Issue Tracker</ExternalLink>. Er ist öffentlich: Schreib dort nie
          Beträge, Namen oder Kontonummern hin und hänge keine Dokumente an.
        </p>
      </section>
    </ContentPage>
  );
}
