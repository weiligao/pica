import { ExternalLink } from "@/app/components/ExternalLink";

export function PrivacyDe() {
  return (
    <>
      <section>
        <h2>Überblick</h2>
        <p>
          Eine Person betreibt diese Installation von Pica privat für die eigene Familie und bietet sie niemand anderem
          an.
        </p>
      </section>

      <section>
        <h2>Dein Profil</h2>
        <p>Pica speichert über dich:</p>
        <ul>
          <li>den Namen, den du angibst. Die anderen in deiner Familie sehen ihn</li>
          <li>
            den öffentlichen Teil deiner Passkeys und wann du sie erstellt hast. Fingerabdruck, Gesicht und PIN bleiben
            auf deinem Gerät
          </li>
          <li>in welcher Währung du Summen siehst</li>
          <li>
            wo du angemeldet bist, bis 7 Tage nach dem letzten Besuch, höchstens 90 Tage, oder bis du dich abmeldest
          </li>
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
          Claude von <ExternalLink href="https://www.anthropic.com">Anthropic</ExternalLink> (USA) liest ein Dokument
          und sendet es an Pica. Pica vergleicht es mit dem, was Claude gelesen hat, und behält es nur im
          Arbeitsspeicher, bis die Antwort gesendet ist.
        </p>
        <p>Pica speichert daraus:</p>
        <ul>
          <li>
            Bank, Art, Währung und die letzten Ziffern der Kontonummern, dazu den Namen, der auf dem Auszug steht, und
            die Adresse des Online-Bankings, wenn ihr sie eintragt
          </li>
          <li>die ganze Kontonummer nur als Prüfwert, aus dem sie sich nicht ablesen lässt</li>
          <li>
            Kontostände und Zahlungen mit dem Text der Bank. Lange Nummern darin werden gekürzt. Von einer Zahlung
            werden die andere Kontonummer, die Referenz und bei einer Lastschrift die Nummern des Empfängers und deiner
            Erlaubnis zusätzlich als Prüfwerte gespeichert
          </li>
          <li>
            was in einem Depot oder einer Säule 3a liegt: Name, Nummer, Art (auch die, die ihr selbst wählt), Anzahl,
            Preis, Kaufpreis und Wert
          </li>
          <li>
            Käufe, Verkäufe, Ausschüttungen und Gebühren eines Depots: Tag, Anzahl, Preis, Betrag, Kosten und Steuern.
            Die Auftragsnummer nur als Prüfwert
          </li>
          <li>
            von Pensionskassen, Lebensversicherungen und Vorsorgeverträgen: den Wert, Einzahlungen, Zulagen und Zins
            eines Jahres und ihre Prognosen für Rente und Kapital im Alter
          </li>
          <li>
            von Hypotheken und Krediten: die Schuld, Zins, Rückzahlung, Gebühren und Fristen, und wer die Schuld mit
            welchem Anteil trägt, dazu die geplanten Rückzahlungen, die ihr selbst erfasst
          </li>
          <li>von Festgeldern: Zinssatz und letzten Tag, aus dem Auszug oder von euch eingetragen</li>
          <li>
            von wem oder an wen eine Zahlung ging und wofür, wie Claude es gelesen hat, und die Kategorien, die ihr
            selbst wählt. Dazu, welche Zahlungen ihr als Firmenspesen markiert und ob sie zurückbezahlt sind, auch mit
            welchem Lohn, und welche auffälligen Zahlungen ihr als in Ordnung bestätigt und welche Grenzen ihr dafür und
            für Kontostände wählt
          </li>
          <li>
            Art, Namen, Ordner, Kennung in OneDrive und Prüfwert der Datei, und was wann mit ihr geschehen ist. Im Namen
            kann eine Person stehen, zum Beispiel wer eine Wohnung von euch mietet
          </li>
        </ul>
        <p>Alle in deiner Familie, die Zugang zu Pica haben, sehen diese Angaben.</p>
        <p>
          Passwörter für geschützte PDFs speichert Pica verschlüsselt, mit dem, wofür sie sind, bis ihr sie löscht. Pica
          zeigt sie niemandem an. Es öffnet damit solche Dateien beim Import und sendet Claude nur den Text daraus.
        </p>
        <p>
          Nur wer diese Installation betreibt, sieht und ändert den Pfad des Ordners, aus dem Claude importiert. Pica
          speichert ihn, bis er geändert wird, und sendet ihn Claude bei jedem Import.
        </p>
        <p>
          In einem Probelauf importiert Pica nichts davon. Für den Bericht speichert es Namen, Kennung, Art und Absender
          der Dateien, Bank, Art und letzte Ziffern der Konten, Prüfwerte, Zeiträume und Kontostände, aber keine
          Zahlungen. Nur wer diese Installation betreibt, sieht sie. Sie werden gelöscht, wenn der Probelauf endet, oder
          nach 7 bis 8 Tagen.
        </p>
      </section>

      <section>
        <h2>Immobilien</h2>
        <p>
          Von euren Immobilien speichert Pica, was ihr selbst eintragt: Name, Art, Land, Werte, wem welcher Anteil ab
          wann gehört, welche Zahlungen dazugehören, auch nach Person oder Firma, Beträge aus der Abrechnung der
          Hausverwaltung und den Schreiben der Steuerbehörde, und wenn ihr wollt die Adresse. Dazu können Namen von
          Personen gehören, die keinen Zugang zu Pica haben. Kommt jemand davon nirgends mehr vor, löscht Pica den
          Namen. Löscht ihr eine Immobilie, löscht Pica alle diese Angaben. Alle in deiner Familie, die Zugang zu Pica
          haben, sehen sie.
        </p>
        <p>
          Zu einem Mietverhältnis speichert Pica, was ihr eintragt: Name der Mietpartei, Dauer, Mieten, Kaution und,
          wenn ihr wollt, Telefon und E-Mail. Ist es beendet, fragt Pica unter «Prüfen», ob Telefon und E-Mail gelöscht
          werden können, und löscht sie, sobald ihr es bestätigt. Der Rest bleibt, bis ihr das Mietverhältnis oder die
          letzte Immobilie davon löscht. Alle mit Zugang zu Pica sehen diese Angaben, Claude erhält sie nicht.
        </p>
        <p>
          Zu einer Immobilie könnt ihr auch Kontakte eintragen, zum Beispiel die Hausverwaltung, mit Name, Telefon und
          E-Mail. Sie bleiben, bis ihr sie oder die Immobilie löscht. Alle mit Zugang zu Pica sehen sie, Claude erhält
          sie nicht. Pica speichert auch, welche Dokumente ihr einer Immobilie zuordnet.
        </p>
      </section>

      <section>
        <h2>Wechselkurse</h2>
        <p>
          Pica holt sie einmal am Tag bei der{" "}
          <ExternalLink href="https://www.ecb.europa.eu">Europäischen Zentralbank</ExternalLink>. Dabei sendet es nichts
          über dich oder deine Konten.
        </p>
      </section>

      <section>
        <h2>Pensionierung</h2>
        <p>
          Trägt jemand unter «Pensionierung» Angaben zu dir ein, speichert Pica das Geburtsjahr, das Alter bei der
          Pensionierung und bis zu welchem Alter das Geld reichen soll, dazu Ausgaben, Krankenkassenprämie, Erspartes
          und Renten pro Monat. Alle in deiner Familie sehen und ändern sie. Sie bleiben gespeichert, bis jemand sie
          dort löscht oder dein Profil gelöscht wird. Ob du bei einer Pensionskasse oder Versicherung die Rente oder das
          Kapital wählst, bleibt bei diesem Konto gespeichert. Die Ergebnisse speichert Pica nicht, und niemand
          ausserhalb erhält etwas davon.
        </p>
      </section>

      <section>
        <h2>Steuern</h2>
        <p>
          Trägt jemand unter «Steuern» einen Wohnsitz von dir ein, speichert Pica Land, Kanton, ab wann er gilt und ob
          es ein Zuhause in einem anderen Land gibt. Alle in deiner Familie sehen und ändern das. Es bleibt gespeichert,
          bis jemand es dort löscht oder dein Profil gelöscht wird. Die Angaben für die Steuererklärung berechnet Pica
          bei jedem Besuch neu. Niemand ausserhalb erhält etwas davon.
        </p>
      </section>

      <section>
        <h2>Änderungsverlauf</h2>
        <p>
          Pica speichert, wer in deiner Familie wann was darin geändert hat. Bei Konten, Kategorien, Regeln und
          Antworten gehören die Angaben vorher und nachher dazu, auch Namen, die ihr wählt, und die Person oder Firma
          einer Zahlung. Bei Immobilien, Mietverhältnissen, Kontakten, Pensionierung und Wohnsitzen speichert es nur,
          was geändert wurde, nicht die Werte. So sind sie weg, sobald ihr sie löscht. Alle in deiner Familie, die
          Zugang zu Pica haben, sehen das im Protokoll. Einträge lassen sich nicht ändern und bleiben, solange es diese
          Installation gibt. Wird ein Profil gelöscht, bleiben die Einträge dieser Person ohne ihren Namen.
        </p>
      </section>

      <section>
        <h2>Preisindexe für Indexmieten</h2>
        <p>
          Pica holt sie höchstens einmal am Tag beim{" "}
          <ExternalLink href="https://www.bfs.admin.ch">Schweizer Bundesamt für Statistik</ExternalLink> und bei der{" "}
          <ExternalLink href="https://www.bundesbank.de">Deutschen Bundesbank</ExternalLink>. Dabei sendet es nichts
          über dich, deine Immobilien oder Mieten.
        </p>
      </section>

      <section>
        <h2>Art deiner Anlagen</h2>
        <p>
          Für neue Anlagen in einem Depot oder einer Säule 3a fragt Pica einmal am Tag das Register der{" "}
          <ExternalLink href="https://registers.esma.europa.eu">ESMA</ExternalLink>, der EU-Aufsicht für Wertschriften,
          was sie enthalten. Dabei sendet es nur die ISIN, die internationale Nummer der Anlage, und nichts über dich,
          deine Konten oder Beträge. Öffnest du die Beschreibung eines Fonds, erfährt justetf.com, welcher es ist.
        </p>
      </section>

      <section>
        <h2>In deinem Browser</h2>
        <p>
          Wählst du unter «Darstellung» «Hell» oder «Dunkel», speichert dein Browser das (localStorage, «theme»).
          «Automatisch» löscht den Eintrag. Er wird nie übertragen. Pica misst keine Nutzung und setzt nur drei Cookies.
          Zwei braucht es zum Anmelden: «__Host-session» hält dich angemeldet, «__Host-passkey» gilt fünf Minuten.
          Wählst du im Profil eine Sprache, merkt sich «language» sie 400 Tage lang.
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
          Die Datenbank liegt bei <ExternalLink href="https://neon.com">Neon</ExternalLink> in Frankfurt. Gelöschte
          Daten lassen sich dort noch bis zu 6 Stunden lang wiederherstellen.
        </p>
      </section>
    </>
  );
}
