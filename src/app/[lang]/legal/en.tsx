import { ExternalLink } from "@/app/components/ExternalLink";
import { REPO } from "@/lib/repo";

/** `operator`: whoever hosts Pica decides whether to be named here. */
export function LegalEn({ operator }: { operator: string | undefined }) {
  return (
    <>
      <section>
        <h2>Private use</h2>
        <p>
          {operator ? `${operator} runs this installation of Pica` : "This installation of Pica is run"} privately for
          their own family. It isn&apos;t offered to anybody else. Whoever runs it can technically see all data in it.
        </p>
      </section>

      <section>
        <h2>No financial advice</h2>
        <p>
          Pica puts together information from your documents and can be wrong. The originals are what counts. Pica gives
          no investment, tax or legal advice.
        </p>
      </section>

      <section>
        <h2>Source code and license</h2>
        <p>
          Source code: <ExternalLink href={REPO}>github.com/weiligao/pica</ExternalLink>, under the{" "}
          <ExternalLink href={`${REPO}/blob/main/LICENSE`}>MIT license</ExternalLink>, without any warranty.
        </p>
      </section>

      <section>
        <h2>Contact</h2>
        <p>
          Whoever runs this installation answers questions about your data. Report errors in the program in the{" "}
          <ExternalLink href={`${REPO}/issues`}>GitHub issue tracker</ExternalLink>. It is public: never include
          amounts, names or account numbers there, and attach no documents.
        </p>
      </section>
    </>
  );
}
