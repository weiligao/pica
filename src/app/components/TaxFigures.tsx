import Link from "next/link";
import type { ReactNode } from "react";
import { accountLine, accountName } from "@/lib/account-text";
import { fill, formatAmount, formatDay, formatPeriod, type Messages } from "@/lib/i18n";
import { percentOf } from "@/lib/loans";
import { placeOf } from "@/lib/tax-text";
import { taxYear, type TaxFigures as Figures, type YearEnd } from "@/lib/taxes";
import { AccountRow } from "./AccountRow";
import { Amount } from "./Amount";
import { Disclosure } from "./Disclosure";
import { Explained } from "./Explained";
import { measure } from "./Holdings";
import { heading, hint, list, textLink } from "./styles";
import { TradeLine } from "./TradeLine";

type Return = Figures["returns"][number];
type Property = Return["properties"][number];

function Section({
  title,
  explanation,
  messages,
  children,
}: {
  title: string;
  explanation: string;
  messages: Messages;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h3 className={heading}>
        <Explained title={title} closeLabel={messages.common.close}>
          <p>{explanation}</p>
        </Explained>
      </h3>
      {children}
    </section>
  );
}

const Missing = ({ messages }: { messages: Messages }) => (
  <span className="block text-sm font-medium text-alert">{messages.taxes.missing}</span>
);

/** An account's figure on the last day of the year, or what is known instead. */
function Balance({ account, messages: m }: { account: YearEnd; messages: Messages }) {
  const { balance, knownOn, currency } = account;
  const texts = m.taxes;
  if (balance !== null && knownOn === null) {
    return (
      <span className="font-medium text-rock-900">
        <Amount amount={balance} currency={currency} messages={m} />
      </span>
    );
  }
  return (
    <>
      <Missing messages={m} />{" "}
      {balance !== null && knownOn !== null && (
        <span className="block text-sm text-rock-600">
          {fill(texts.lastKnown, {
            day: formatDay(knownOn, m),
            amount: `${currency} ${formatAmount(balance, m)}`,
          })}
        </span>
      )}
    </>
  );
}

/** What a depot held on the last day of the year, or when it was last known. */
function Depot({ account, messages: m }: { account: Return["accounts"][number]; messages: Messages }) {
  const { securities, knownOn, currency } = account;
  return (
    <div className="space-y-2">
      <h4 className="text-sm font-medium break-words text-rock-900">
        {accountName(account, m)} <span className="font-normal text-rock-600">{accountLine(account, m)}</span>
      </h4>
      {knownOn && <p className={hint}>{fill(m.taxes.securitiesEarlier, { day: formatDay(knownOn, m) })}</p>}
      <ul className={list}>
        {securities.map((security) => (
          <li key={security.id} className="flex items-start justify-between gap-3 px-4 py-3 text-sm">
            <span className="min-w-0 break-words">
              <span className="block font-medium text-rock-900">{security.name}</span>{" "}
              {[security.isin && fill(m.holdings.isin, { isin: security.isin }), measure(security, currency, m)].map(
                (detail) =>
                  detail && (
                    <span key={detail} className="block text-rock-600">
                      {detail}{" "}
                    </span>
                  ),
              )}
            </span>
            <span className="font-medium text-rock-900">
              <Amount amount={security.value} currency={currency} messages={m} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** In the order of the Swiss forms: income, then wealth. */
const TYPED = ["rentalValue", "taxValue", "fundBalance"] as const;

/** What happened in a depot in the year, and what it paid out before taxes. */
function DepotYear({ depot, messages: m }: { depot: Return["depots"][number]; messages: Messages }) {
  const texts = m.taxes;
  return (
    <div className="space-y-2">
      <h4 className="text-sm font-medium break-words text-rock-900">
        {accountName(depot, m)} <span className="font-normal text-rock-600">{accountLine(depot, m)}</span>
      </h4>
      <ul className={list}>
        {depot.trades.map((trade) => (
          <li key={trade.id} className="px-4 py-3 text-sm">
            <TradeLine trade={trade} messages={m} />
            {trade.isin && <p className="text-rock-600">{fill(m.holdings.isin, { isin: trade.isin })}</p>}
            <Link
              href={`/documents/${trade.documentId}`}
              prefetch={false}
              className={`${textLink} inline-flex min-h-6 items-center`}
            >
              {m.returns.toDocument}
              <span className="sr-only">
                : {trade.name}, {formatDay(trade.day, m)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {depot.gross.length > 0 && (
        <dl className="space-y-1 px-4 text-sm text-rock-900">
          {depot.gross.map(({ hasSwissTax, currency, sum }) => (
            <div key={`${hasSwissTax} ${currency}`} className="flex justify-between gap-3">
              <dt>{hasSwissTax ? texts.grossWithTax : texts.grossWithoutTax}</dt>
              <dd className="font-medium">
                <Amount amount={sum} currency={currency} messages={m} />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

const isMissing = ({ balance, knownOn }: { balance: string | null; knownOn: string | null }) =>
  balance === null || knownOn !== null;

const gapsOf = ({ rent }: Property, m: Messages, hasInterest: boolean) => {
  const named = ({ account, without }: (typeof rent.accountsWithout)[number]) =>
    [
      `${account.name ?? m.accountTypes[account.type]} ·· ${account.lastDigits}`,
      without.map((days) => formatPeriod(days, m)).join("; "),
    ] as const;
  const texts = m.propertyPayments;
  const fillIn = (text: string, [name, days]: readonly [string, string]) => fill(text, { account: name, days });
  const unclear = rent.payments.filter(({ part }) => part === "unclear").length;
  return [
    ...(unclear > 0 ? [fill(texts.unclear, { count: String(unclear) })] : []),
    ...rent.accountsWithout.map((each) => fillIn(texts.statementsMissing, named(each))),
    ...rent.accountsNoted.map((each) => fillIn(texts.statementsNoted, named(each))),
    ...(hasInterest
      ? rent.mortgagesUnknown.map((account) => fillIn(texts.interestUnknown, named({ account, without: [] })))
      : []),
    ...(hasInterest ? rent.mortgagesWithout.map((each) => fillIn(texts.interestMissing, named(each))) : []),
  ];
};

function PropertyPart({
  property,
  hasInterest,
  messages: m,
}: {
  property: Property;
  hasInterest: boolean;
  messages: Messages;
}) {
  const texts = m.taxes;
  const { id, name, country, currency, share, rent, figures, treatment, typed } = property;
  const rows = [
    // Without any payment, zero would look like a figure.
    ...(rent.payments.length > 0 ? [[texts.rent, figures.rent] as const, [texts.costs, figures.costs] as const] : []),
    ...(hasInterest && rent.figures?.interest !== null ? [[texts.propertyInterest, figures.interest] as const] : []),
    ...TYPED.flatMap((key) => (typed[key] === null ? [] : [[texts[key], typed[key]] as const])),
  ];
  return (
    <li className="space-y-3 px-4 py-3 text-sm text-rock-900">
      <div>
        <Link href={`/properties/${id}`} className={`${textLink} break-words`}>
          {name}
        </Link>
        <p className="text-rock-600">
          {m.properties.countries[country]} · {fill(texts.share, { share: percentOf(share) })}
        </p>
      </div>
      <dl className="space-y-1">
        {rows.map(([term, amount]) => (
          <div key={term} className="flex justify-between gap-3">
            <dt>{term}</dt>
            <dd className="font-medium">
              {amount === null ? <Missing messages={m} /> : <Amount amount={amount} currency={currency} messages={m} />}
            </dd>
          </div>
        ))}
      </dl>
      {figures.costsBy.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-rock-600">
          {figures.costsBy.map(({ category, amount }) => (
            <li key={category}>
              {category === null ? texts.otherCosts : m.categories[category]}:{" "}
              {amount === null ? texts.missing : <Amount amount={amount} currency={currency} messages={m} />}
            </li>
          ))}
        </ul>
      )}
      {rent.payments.length === 0 && <p className="text-rock-600">{m.propertyPayments.empty}</p>}
      {treatment && <p>{texts.treatments[treatment]}</p>}
      {gapsOf(property, m, hasInterest).map((gap) => (
        <p key={gap} className="break-words">
          <span className="font-medium text-alert">{texts.missing}:</span> {gap}
        </p>
      ))}
    </li>
  );
}

/** Each category with its total of the year. */
const Totals = ({ totals, messages: m }: { totals: Return["earned"] | Return["paid"]; messages: Messages }) => (
  <dl className={list}>
    {totals.map(({ category, currency, sum }) => (
      <div key={`${category} ${currency}`} className="flex justify-between gap-3 px-4 py-3 text-sm text-rock-900">
        <dt>{m.categories[category]}</dt>
        <dd className="font-medium">
          <Amount amount={sum} currency={currency} messages={m} />
        </dd>
      </div>
    ))}
  </dl>
);

function OneReturn({ figures, taxReturn, messages: m }: { figures: Figures; taxReturn: Return; messages: Messages }) {
  const texts = m.taxes;
  const { country, stays, accounts, depots, loans, properties, earned, paid, has, isWhole } = taxReturn;
  const day = formatDay(taxYear(figures.year).lastDay, m);
  // In Switzerland all debts are asked for, with their interest; in Germany only what belongs to a property.
  const hasInterest = country === "DE";
  const missing =
    accounts.filter(isMissing).length +
    loans.filter((loan) => isMissing(loan) || loan.without.length > 0).length +
    properties.filter(
      (property) =>
        gapsOf(property, m, hasInterest).length > 0 ||
        property.figures.rent === null ||
        property.figures.costs === null,
    ).length;
  const withSecurities = accounts.filter(({ securities }) => securities.length > 0);
  const papers = texts.papersOf[country];
  const own = properties.filter((property) => property.country === country);
  const needed = [
    ...(isWhole && stays.length > 0 ? [papers.salary] : []),
    ...(isWhole ? has.banks.map((bank) => fill(papers.bank, { bank })) : []),
    ...(isWhole ? has.retirement.map((bank) => fill(papers.retirement, { bank })) : []),
    ...[...new Set(country === "CH" ? loans.map(({ bank }) => bank) : own.flatMap(({ banks }) => banks))].map((bank) =>
      fill(papers.loan, { bank }),
    ),
    ...own.flatMap(({ name }) => [fill(papers.property, { name }), fill(papers.propertyCosts, { name })]),
  ];
  return (
    <section className="space-y-6">
      <div className="space-y-2 text-sm text-rock-800">
        <h2 className="text-lg font-semibold text-rock-900">{texts.returnTitles[country]}</h2>
        {stays.map((stay) => (
          <p key={stay.id}>{fill(texts.lived, { place: placeOf(stay, m), days: formatPeriod(stay.days, m) })}</p>
        ))}
        {stays.length === 0 && <p>{texts.onlyProperty[country]}</p>}
        {missing > 0 && (
          <p className="font-medium text-alert">
            {missing === 1 ? texts.missingOne : fill(texts.missingMany, { count: String(missing) })}
          </p>
        )}
      </div>
      {earned.length > 0 && (
        <Section title={texts.earned} explanation={texts.earnedHint} messages={m}>
          <Totals totals={earned} messages={m} />
        </Section>
      )}
      {accounts.length > 0 && (
        <Section title={fill(texts.accounts, { day })} explanation={texts.accountsHint} messages={m}>
          <ul className={list}>
            {accounts.map((account) => (
              <AccountRow key={account.id} account={account} messages={m}>
                <Balance account={account} messages={m} />
              </AccountRow>
            ))}
          </ul>
          {accounts.some(({ balance }) => balance === null) && <p className={hint}>{texts.noStatement}</p>}
        </Section>
      )}
      {withSecurities.length > 0 && (
        <Section title={fill(texts.securities, { day })} explanation={texts.securitiesHint} messages={m}>
          {withSecurities.map((account) => (
            <Depot key={account.id} account={account} messages={m} />
          ))}
        </Section>
      )}
      {depots.length > 0 && (
        <Section title={texts.trades} explanation={texts.tradesHint} messages={m}>
          {depots.map((depot) => (
            <DepotYear key={depot.id} depot={depot} messages={m} />
          ))}
        </Section>
      )}
      {loans.length > 0 && (
        <Section title={fill(texts.loans, { day })} explanation={texts.loansHint} messages={m}>
          <ul className={list}>
            {loans.map((loan) => (
              <AccountRow key={loan.id} account={loan} messages={m}>
                <Balance account={loan} messages={m} />{" "}
                <span className="block text-sm text-rock-800">
                  {texts.interest}: <Amount amount={loan.interest} currency={loan.currency} messages={m} />
                </span>{" "}
                {loan.without.length > 0 && (
                  <span className="block text-sm text-alert">
                    {fill(texts.interestMissing, {
                      days: loan.without.map((days) => formatPeriod(days, m)).join("; "),
                    })}
                  </span>
                )}
              </AccountRow>
            ))}
          </ul>
        </Section>
      )}
      {properties.length > 0 && (
        <Section title={texts.properties} explanation={texts.propertiesHint} messages={m}>
          <ul className={list}>
            {properties.map((property) => (
              <PropertyPart key={property.id} property={property} hasInterest={hasInterest} messages={m} />
            ))}
          </ul>
        </Section>
      )}
      {paid.length > 0 && (
        <Section title={texts.paid} explanation={texts.paidHint} messages={m}>
          <Totals totals={paid} messages={m} />
        </Section>
      )}
      <Disclosure title={texts.papers}>
        <ul className="list-disc space-y-1 pl-5 text-sm break-words text-rock-800">
          {needed.map((paper) => (
            <li key={paper}>{paper}</li>
          ))}
        </ul>
      </Disclosure>
    </section>
  );
}

/** What Pica has for somebody's tax returns of a year, one after the other, and what is missing. */
export function TaxFigures({ figures, messages: m }: { figures: Figures; messages: Messages }) {
  const texts = m.taxes;
  const { returns, unknown, certificates, stays } = figures;
  const warnings = [
    ...(unknown ? [fill(texts.unknown, { days: formatPeriod(unknown, m) })] : []),
    ...(new Set(stays.map(({ country }) => country)).size > 1 ? [texts.moved] : []),
    ...(stays.some(({ hasOtherHome }) => hasOtherHome) ? [texts.otherHome] : []),
    ...(figures.hasOpenAccounts ? [texts.openAccounts] : []),
    ...figures.undivided.map((loan) =>
      fill(texts.undivided, { loan: `${accountName(loan, m)}, ${accountLine(loan, m)}` }),
    ),
  ];
  return (
    <div className="space-y-10">
      {warnings.length > 0 && (
        <ul className="space-y-2 text-sm text-rock-800">
          {warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      )}
      {returns.length === 0 && !unknown && <p className={hint}>{texts.noReturn}</p>}
      {returns.map((each) => (
        <OneReturn key={each.country} figures={figures} taxReturn={each} messages={m} />
      ))}
      {certificates.length > 0 && (
        <Section title={texts.certificates} explanation={texts.certificatesHint} messages={m}>
          <ul className={list}>
            {certificates.map(({ id, name }) => (
              <li key={id} className="px-4 py-3">
                <Link href={`/documents/${id}`} className={`${textLink} break-words`}>
                  {name}
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
