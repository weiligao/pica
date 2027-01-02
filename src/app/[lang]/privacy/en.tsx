import { ExternalLink } from "@/app/components/ExternalLink";

export function PrivacyEn() {
  return (
    <>
      <section>
        <h2>Overview</h2>
        <p>One person runs this installation of Pica privately for their own family and offers it to nobody else.</p>
      </section>

      <section>
        <h2>Your profile</h2>
        <p>Pica stores about you:</p>
        <ul>
          <li>the name you enter. The others in your family see it</li>
          <li>
            the public part of your passkeys and when you created them. Fingerprint, face and PIN stay on your device
          </li>
          <li>in which currency you see totals</li>
          <li>where you are signed in, until 7 days after your last visit, 90 days at most, or until you sign out</li>
          <li>
            your recovery code and open invitations, both only as a check value from which they can&apos;t be read
          </li>
        </ul>
        <p>
          Against misuse, Pica counts sign-in attempts per internet address. The address is made unrecognizable for this
          and no longer used after one minute. Whoever runs this installation deletes your profile on request.
        </p>
      </section>

      <section>
        <h2>Import of documents</h2>
        <p>
          Claude by <ExternalLink href="https://www.anthropic.com">Anthropic</ExternalLink> (USA) reads a document and
          sends it to Pica. Pica compares it with what Claude has read, and only keeps it in working memory until the
          answer is sent.
        </p>
        <p>Pica stores from it:</p>
        <ul>
          <li>
            bank, type, currency and the last digits of the account numbers, the name printed on the statement, and the
            address of the online banking if you enter it
          </li>
          <li>the full account number only as a check value from which it can&apos;t be read</li>
          <li>
            balances and payments with the bank&apos;s text. Long numbers in it are shortened. Of a payment, the other
            account number, the reference and, for a direct debit, the numbers of the recipient and of your permission
            are also kept as check values
          </li>
          <li>
            what is in a securities account or a Säule 3a: name, number, type (also one you choose yourselves), units,
            price, purchase price and value
          </li>
          <li>
            purchases, sales, payouts and fees of a securities account: day, units, price, amount, costs and taxes. The
            order number only as a check value
          </li>
          <li>
            from pension funds, life insurance and retirement contracts: the value, a year&apos;s contributions,
            allowances and interest, and their forecasts for pension and lump sum
          </li>
          <li>
            from mortgages and loans: the debt, interest, repayment, fees and deadlines, and who owes which share of the
            debt, and the planned repayments you enter yourselves
          </li>
          <li>from time deposits: interest rate and last day, from the statement or entered by you</li>
          <li>
            who a payment came from or went to and what for, as Claude has read it, and the categories you choose
            yourselves. Also which payments you mark as work expenses and whether they are paid back, also with which
            salary, and which unusual payments you confirm as all right and which limits you choose for them and for
            balances
          </li>
          <li>
            type, name, folder, OneDrive ID and check value of the file, and what happened to it when. The name can
            contain a person, for example who rents a flat from you
          </li>
        </ul>
        <p>Everybody in your family with access to Pica sees this information.</p>
        <p>
          Pica stores passwords for protected PDFs encrypted, with what they are for, until you delete them. Pica shows
          them to nobody. It uses them to open such files during the import, and sends Claude only the text from them.
        </p>
        <p>
          Only whoever runs this installation sees and changes the path of the folder Claude imports from. Pica stores
          it until it is changed, and sends it to Claude with every import.
        </p>
        <p>
          In a dry run, Pica imports none of this. For the report it stores name, ID, type and sender of the files,
          bank, type and last digits of the accounts, check values, periods and balances, but no payments. Only whoever
          runs this installation sees them. They are deleted when the dry run ends, or after 7 to 8 days.
        </p>
      </section>

      <section>
        <h2>Properties</h2>
        <p>
          About your properties, Pica stores what you enter yourselves: name, type, country, values, who owns which
          share from when, which payments belong to them, also by person or company, amounts from the property
          manager&apos;s statement and the tax authority&apos;s letters, and the address if you like. This can include
          names of people without access to Pica. If one of them no longer appears anywhere, Pica deletes the name. If
          you delete a property, Pica deletes all this information. Everybody in your family with access to Pica sees
          it.
        </p>
        <p>
          About a tenancy, Pica stores what you enter: the tenant&apos;s name, duration, rents, deposit and, if you
          like, phone and e-mail. Once it has ended, Pica asks under “To check” whether phone and e-mail can be deleted,
          and deletes them as soon as you confirm. The rest stays until you delete the tenancy or its last property.
          Everybody with access to Pica sees this information, Claude doesn&apos;t receive it.
        </p>
        <p>
          You can also enter contacts for a property, for example the property manager, with name, phone and e-mail.
          They stay until you delete them or the property. Everybody with access to Pica sees them, Claude doesn&apos;t
          receive them. Pica also stores which documents you assign to a property.
        </p>
      </section>

      <section>
        <h2>Exchange rates</h2>
        <p>
          Pica gets them once a day from the{" "}
          <ExternalLink href="https://www.ecb.europa.eu">European Central Bank</ExternalLink>. It sends nothing about
          you or your accounts.
        </p>
      </section>

      <section>
        <h2>Retirement</h2>
        <p>
          If somebody enters details about you under “Retirement”, Pica stores the year of birth, the age at retirement
          and until what age the money should last, and monthly expenses, health insurance premium, savings and
          pensions. Everybody in your family sees and can change them. They stay stored until somebody deletes them
          there or your profile is deleted. Whether you choose the pension or the lump sum of a pension fund or
          insurance is stored with that account. Pica doesn&apos;t store the results, and nobody outside receives any of
          it.
        </p>
      </section>

      <section>
        <h2>Taxes</h2>
        <p>
          If somebody enters a residence of yours under “Taxes”, Pica stores the country, the canton, from when it
          applies and whether there is a home in another country. Everyone in your family sees and can change this. It
          stays stored until somebody deletes it there or your profile is deleted. Pica calculates the figures for the
          tax return anew on every visit. Nobody outside receives any of it.
        </p>
      </section>

      <section>
        <h2>Change history</h2>
        <p>
          Pica stores who in your family changed what in it, and when. For accounts, categories, rules and answers, this
          includes the values before and after, also names you choose and the person or company of a payment. For
          properties, tenancies, contacts, retirement and residences it only stores what was changed, not the values, so
          that they are gone once you delete them. Everybody in your family with access to Pica sees this in the log.
          Entries can&apos;t be changed and stay as long as this installation exists. If somebody&apos;s profile is
          deleted, their entries stay without their name.
        </p>
      </section>

      <section>
        <h2>Price indexes for index-linked rents</h2>
        <p>
          Pica gets them at most once a day from the{" "}
          <ExternalLink href="https://www.bfs.admin.ch">Swiss Federal Statistical Office</ExternalLink> and the{" "}
          <ExternalLink href="https://www.bundesbank.de">Deutsche Bundesbank</ExternalLink>. It sends nothing about you,
          your properties or rents.
        </p>
      </section>

      <section>
        <h2>Type of your investments</h2>
        <p>
          For new investments in a securities account or a Säule 3a, Pica asks the register of{" "}
          <ExternalLink href="https://registers.esma.europa.eu">ESMA</ExternalLink>, the EU&apos;s authority for
          securities, once a day what they contain. It only sends the ISIN, the investment&apos;s international number,
          and nothing about you, your accounts or amounts. If you open the description of a fund, justetf.com learns
          which one it is.
        </p>
      </section>

      <section>
        <h2>In your browser</h2>
        <p>
          If you choose “Light” or “Dark” under “Appearance”, your browser stores it (localStorage, “theme”).
          “Automatic” deletes the entry. It is never transmitted. Pica doesn&apos;t measure usage and sets only three
          cookies. Two are needed to sign in: “__Host-session” keeps you signed in, “__Host-passkey” is valid for five
          minutes. If you choose a language in your profile, “language” remembers it for 400 days.
        </p>
      </section>

      <section>
        <h2>Hosting</h2>
        <p>
          Pica runs at <ExternalLink href="https://vercel.com">Vercel Inc.</ExternalLink> (USA). Vercel logs for every
          request: IP address, browser type, address requested, date and time.{" "}
          <ExternalLink href="https://vercel.com/legal/privacy-policy">Vercel&apos;s privacy policy</ExternalLink>{" "}
          applies.
        </p>
        <p>
          The database is at <ExternalLink href="https://neon.com">Neon</ExternalLink> in Frankfurt. Deleted data can
          still be restored there for up to 6 hours.
        </p>
      </section>
    </>
  );
}
