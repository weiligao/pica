import { fill, formatDay, formatFigure, formatMonth, type Messages } from "@/lib/i18n";
import { byIndex, earliestRaise } from "@/lib/index-rent";
import { fromCents, toCents } from "@/lib/import/amounts";
import { hasIndex, indexKey, type IndexChange, type IndexChanges } from "@/lib/price-indexes";
import { depositProblem, isOver, rentsOn, totalRent, type Deposit, type Tenancy } from "@/lib/tenancies";
import { Amount } from "./Amount";
import { DepositForm } from "./DepositForm";
import { ExternalLink } from "./ExternalLink";
import { Disclosure } from "./Disclosure";
import { Explained } from "./Explained";
import type { RentedProperty } from "./RentFields";
import { RentsForm } from "./RentsForm";
import { heading, hint, textLink } from "./styles";
import { NewTenancy, TenancyForm } from "./TenancyForm";

/** Who rents a property today, and on a click who did before. */
export function PropertyTenancies({
  property: { id, name, country, currency },
  others,
  tenancies,
  changes,
  today,
  messages: m,
}: {
  property: RentedProperty & { currency: string };
  /** Properties with the same currency, which the same tenant can rent too. */
  others: RentedProperty[];
  tenancies: Tenancy[];
  /** How the index has changed for the rents that follow one. */
  changes: IndexChanges;
  today: string;
  messages: Messages;
}) {
  const texts = m.tenancies;
  const property = { id, name, country };
  // Only what the browser needs.
  const alsoRentable = others.map((each) => ({ id: each.id, name: each.name, country: each.country }));
  const earlier = tenancies.filter((tenancy) => isOver(tenancy, today));
  const current = tenancies.filter((tenancy) => !isOver(tenancy, today));
  const all = (some: Tenancy[]) =>
    some.map((tenancy) => (
      <TenancyBox
        key={tenancy.id}
        tenancy={tenancy}
        properties={[property, ...alsoRentable]}
        changes={changes}
        currency={currency}
        today={today}
        messages={m}
      />
    ));
  return (
    <section className="space-y-3">
      <h2 className={heading}>
        <Explained title={texts.title} closeLabel={m.common.close}>
          <p>{texts.hint}</p>
          <p>{texts.hintRent}</p>
          <p>{texts.hintDeposit}</p>
        </Explained>
      </h2>
      {current.length > 0 ? all(current) : <p className={hint}>{texts.empty}</p>}
      <Disclosure title={texts.add}>
        <NewTenancy property={property} others={alsoRentable} currency={currency} today={today} messages={m} />
      </Disclosure>
      {earlier.length > 0 && (
        <Disclosure title={fill(texts.earlier, { count: String(earlier.length) })}>{all(earlier)}</Disclosure>
      )}
    </section>
  );
}

const row = "flex flex-wrap justify-between gap-x-3";

function TenancyBox({
  tenancy,
  properties,
  changes,
  currency,
  today,
  messages: m,
}: {
  tenancy: Tenancy;
  properties: RentedProperty[];
  changes: IndexChanges;
  currency: string;
  today: string;
  messages: Messages;
}) {
  const texts = m.tenancies;
  const { name, phone, email, firstDay, lastDay, deposit } = tenancy;
  const isEnded = isOver(tenancy, today);
  const rents = rentsOn(
    tenancy,
    isEnded && lastDay ? lastDay : today,
    properties.map(({ id }) => id),
  );
  const start = fill(firstDay > today ? texts.from : texts.since, { day: formatDay(firstDay, m) });
  const end = lastDay && formatDay(lastDay, m);
  const open = end ? fill(texts.until, { since: start, day: end }) : start;
  const days = isEnded && end ? fill(texts.period, { from: formatDay(firstDay, m), to: end }) : open;
  return (
    <article className="space-y-3 rounded-md border border-rock-200 bg-surface p-4 text-sm text-rock-800">
      <div>
        <h3 className="text-base font-medium break-words text-rock-900">{name}</h3>
        <p className="text-rock-600">{days}</p>
        {(phone ?? email) && (
          <p className="flex flex-wrap gap-x-4">
            {phone && (
              <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className={`${textLink} inline-block min-h-6`}>
                {phone}
              </a>
            )}
            {email && (
              <a href={`mailto:${email}`} className={`${textLink} inline-block min-h-6 min-w-0 break-all`}>
                {email}
              </a>
            )}
          </p>
        )}
      </div>
      <dl className="space-y-1">
        {rents.map(({ propertyId, net, additionalCosts }) => {
          const which = rents.length > 1 ? `, ${properties.find(({ id }) => id === propertyId)?.name ?? ""}` : "";
          return [
            <div key={`${propertyId}-net`} className={row}>
              <dt className="min-w-0 break-words">{texts.net + which}</dt>
              <dd className="ml-auto">
                <Amount amount={net} currency={currency} messages={m} />
              </dd>
            </div>,
            additionalCosts !== null && (
              <div key={`${propertyId}-costs`} className={row}>
                <dt className="min-w-0 break-words">{texts.costs + which}</dt>
                <dd className="ml-auto">
                  <Amount amount={additionalCosts} currency={currency} messages={m} />
                </dd>
              </div>
            ),
          ];
        })}
        <div className={`${row} font-bold text-rock-900`}>
          <dt>{texts.total}</dt>
          <dd className="ml-auto">
            <Amount amount={totalRent(rents)} currency={currency} messages={m} />
          </dd>
        </div>
      </dl>
      {!isEnded && (
        <IndexRents
          tenancy={tenancy}
          rents={rents}
          properties={properties}
          changes={changes}
          currency={currency}
          today={today}
          messages={m}
        />
      )}
      {deposit && <DepositFacts deposit={deposit} isTenancyOver={isEnded} currency={currency} messages={m} />}
      <Disclosure title={fill(texts.rentsTitle, { name })}>
        <RentsForm tenancy={tenancy} properties={properties} currency={currency} today={today} messages={m} />
      </Disclosure>
      <Disclosure title={fill(texts.depositOf, { name })}>
        <DepositForm
          tenancyId={tenancy.id}
          tenant={name}
          deposit={deposit}
          currency={currency}
          today={today}
          messages={m}
        />
      </Disclosure>
      <Disclosure title={fill(texts.editOf, { name })}>
        <TenancyForm tenancy={tenancy} messages={m} />
      </Disclosure>
    </article>
  );
}

/** What the net rents that follow an index would be by its latest value. Nothing for one that changes later anyway. */
function IndexRents({
  tenancy,
  rents,
  properties,
  changes,
  currency,
  today,
  messages: m,
}: {
  tenancy: Tenancy;
  /** Those of today. */
  rents: Tenancy["rents"];
  properties: RentedProperty[];
  changes: IndexChanges;
  currency: string;
  today: string;
  messages: Messages;
}) {
  const texts = m.indexRent;
  const indexed = rents.flatMap((rent) => {
    const property = properties.find(({ id }) => id === rent.propertyId);
    const isLast = !tenancy.rents.some(
      ({ propertyId, firstDay }) => propertyId === rent.propertyId && firstDay > rent.firstDay,
    );
    return property && isLast && rent.indexMonth !== null && hasIndex(property.country)
      ? [{ ...rent, name: property.name, country: property.country, month: rent.indexMonth }]
      : [];
  });
  if (indexed.length === 0) {
    return null;
  }
  const countries = new Set(indexed.map(({ country }) => country));
  return (
    <div className="space-y-2">
      <h4 className="font-medium text-rock-900">
        <Explained title={texts.title} closeLabel={m.common.close}>
          <p>{texts.hint}</p>
          {[...countries].map((country) => (
            <p key={country}>{texts.rules[country]}</p>
          ))}
          <p>{texts.noAdvice}</p>
        </Explained>
      </h4>
      {indexed.map((rent) => {
        const { propertyId, net, country, month, name } = rent;
        const change = changes[indexKey(country, month)];
        if (!change) {
          return (
            <p key={propertyId} className="text-rock-600">
              {fill(texts.noValue, { month: formatMonth(month, m) })}
            </p>
          );
        }
        const would = byIndex(net, change);
        const difference = toCents(would) - toCents(net);
        const isHigher = difference > BigInt(0);
        const isLower = difference < BigInt(0);
        const notHigher = isLower ? texts.less : texts.same;
        const label = isHigher ? texts.more : notHigher;
        const value = ({ month: of, value: figure }: IndexChange["from"]) => ({
          month: formatMonth(of, m),
          figure: formatFigure(figure, m),
        });
        const [from, to] = [value(change.from), value(change.to)];
        const { source, url } = texts.sources[country];
        return (
          <div key={propertyId} className="space-y-1">
            <dl className="space-y-1">
              <div className={row}>
                <dt className="min-w-0 break-words">{texts.byIndex + (rents.length > 1 ? `, ${name}` : "")}</dt>
                <dd className="ml-auto">
                  <Amount amount={would} currency={currency} messages={m} />
                </dd>
              </div>
              <div className={`${row} font-medium text-rock-900`}>
                <dt>{label}</dt>
                <dd className="ml-auto">
                  <Amount amount={fromCents(isLower ? -difference : difference)} currency={currency} messages={m} />
                </dd>
              </div>
            </dl>
            {isHigher && (
              <p className="text-rock-600">
                {fill(texts.earliest, { day: formatDay(earliestRaise(country, tenancy.rents, rent, today), m) })}
                {country === "DE" && ` ${texts.germanLimit}`}
              </p>
            )}
            <p className="text-rock-600">
              {fill(texts.values, {
                ...{ from: from.month, before: from.figure, to: to.month, now: to.figure },
                base: change.base.includes("-") ? formatMonth(change.base, m) : change.base,
              })}{" "}
              <ExternalLink href={url}>{source}</ExternalLink>
            </p>
          </div>
        );
      })}
    </div>
  );
}

function DepositFacts({
  deposit,
  isTenancyOver,
  currency,
  messages: m,
}: {
  deposit: Deposit;
  isTenancyOver: boolean;
  currency: string;
  messages: Messages;
}) {
  const texts = m.tenancies;
  const { agreed, bank, isTenants, paidOn, returnedOn, balance, balanceDay } = deposit;
  const problem = depositProblem(deposit, isTenancyOver);
  const facts = [
    { term: texts.agreed, value: <Amount amount={agreed} currency={currency} messages={m} /> },
    ...(balance !== null && balanceDay !== null
      ? [
          {
            term: fill(texts.balanceOn, { day: formatDay(balanceDay, m) }),
            value: <Amount amount={balance} currency={currency} messages={m} />,
          },
        ]
      : []),
    ...(bank ? [{ term: texts.bank, value: bank }] : []),
    ...(paidOn ? [{ term: texts.paidOn, value: formatDay(paidOn, m) }] : []),
    ...(returnedOn ? [{ term: texts.returnedOn, value: formatDay(returnedOn, m) }] : []),
  ];
  return (
    <div className="space-y-1">
      <h4 className="font-medium text-rock-900">{texts.deposit}</h4>
      <dl className="space-y-1">
        {facts.map(({ term, value }) => (
          <div key={term} className={row}>
            <dt className="min-w-0">{term}</dt>
            <dd className="ml-auto min-w-0 break-words">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-rock-600">{isTenants ? texts.isTenants : texts.isNotTenants}</p>
      {problem && <p className="text-alert">{texts.depositProblems[problem]}</p>}
    </div>
  );
}
