import { fill, formatDay, type Messages } from "@/lib/i18n";
import { depositProblem, isOver, rentsOn, totalRent, type Deposit, type Tenancy } from "@/lib/tenancies";
import { Amount } from "./Amount";
import { DepositForm } from "./DepositForm";
import { Disclosure } from "./Disclosure";
import { Explained } from "./Explained";
import type { RentedProperty } from "./RentFields";
import { RentsForm } from "./RentsForm";
import { heading, hint, textLink } from "./styles";
import { NewTenancy, TenancyForm } from "./TenancyForm";

/** Who rents a property today, and on a click who did before. */
export function PropertyTenancies({
  property: { id, name, currency },
  others,
  tenancies,
  today,
  messages: m,
}: {
  property: RentedProperty & { currency: string };
  /** Properties with the same currency, which the same tenant can rent too. */
  others: RentedProperty[];
  tenancies: Tenancy[];
  today: string;
  messages: Messages;
}) {
  const texts = m.tenancies;
  const property = { id, name };
  // Only what the browser needs.
  const alsoRentable = others.map((each) => ({ id: each.id, name: each.name }));
  const earlier = tenancies.filter((tenancy) => isOver(tenancy, today));
  const current = tenancies.filter((tenancy) => !isOver(tenancy, today));
  const all = (some: Tenancy[]) =>
    some.map((tenancy) => (
      <TenancyBox
        key={tenancy.id}
        tenancy={tenancy}
        properties={[property, ...alsoRentable]}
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
  currency,
  today,
  messages: m,
}: {
  tenancy: Tenancy;
  properties: RentedProperty[];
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
