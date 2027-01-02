import { ExternalLink } from "@/app/components/ExternalLink";
import { REPO } from "@/lib/repo";

/** `operator`: whoever hosts Pica decides whether to be named here. */
export function LegalDe({ operator }: { operator: string | undefined }) {
  return (
    <>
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
          <ExternalLink href={`${REPO}/issues`}>GitHub Issue Tracker</ExternalLink>. Er ist öffentlich: Gib dort nie
          Beträge, Namen oder Kontonummern an und hänge keine Dokumente an.
        </p>
      </section>
    </>
  );
}
