import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { BackLink } from "@/app/components/BackLink";
import { Explained } from "@/app/components/Explained";
import { PropertyContacts } from "@/app/components/PropertyContacts";
import { PropertyDocuments } from "@/app/components/PropertyDocuments";
import { PropertyFigures, SmallFigure, TogetherIn } from "@/app/components/PropertyFigures";
import { PropertyForm } from "@/app/components/PropertyForm";
import { PropertyMortgages } from "@/app/components/PropertyMortgages";
import { PropertyRent } from "@/app/components/PropertyRent";
import { PropertyShares } from "@/app/components/PropertyShares";
import { PropertyTenancies } from "@/app/components/PropertyTenancies";
import { PropertyValues } from "@/app/components/PropertyValues";
import { PropertyYears } from "@/app/components/PropertyYears";
import { heading, hint, list } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { SignedInPage } from "@/app/signed-in-page";
import { fill, formatDay, formatFigure, getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { percentOf } from "@/lib/loans";
import { byOwner, swissToday } from "@/lib/properties";
import { accountsFor, propertiesFor } from "@/server/accounts";
import { requireUser } from "@/server/auth/page";
import { family } from "@/server/auth/users";
import { contactsOf } from "@/server/contacts";
import { latestRates, totalsCurrencyOf } from "@/server/currencies";
import { indexChanges } from "@/server/price-indexes";
import { knownCoOwners, yearsOf } from "@/server/properties";
import { documentsOf } from "@/server/property-documents";
import { rentOf, unassignedPayments } from "@/server/property-payments";
import { tenanciesOf } from "@/server/tenancies";

/** Not the property's name, which would stay in the browser's history. */
export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).properties.property };
}

/** One of the three parts of the page, with its sections. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-8">
      <h2 className="border-b border-rock-300 pb-2 text-xl font-bold text-rock-900">{title}</h2>
      {children}
    </div>
  );
}

export default async function PropertyPage({ params }: { params: Promise<{ id: string }> }) {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const { id } = await params;
  const all = await propertiesFor(user.id);
  const property = all.find((candidate) => candidate.id === id);
  if (!property) {
    notFound();
  }
  const { properties: texts, common, home } = messages;
  const { name, kind, country, address, currency, value, values, shares, ownership, mortgages } = property;
  // Also those of other properties, if they have the same currency.
  const assignable = (await accountsFor(user.id)).filter(
    (account) =>
      account.type === "mortgage" &&
      all.every(
        (each) => !each.mortgageIds.includes(account.id) || (each.id !== property.id && each.currency === currency),
      ),
  );
  const { members } = await family();
  const people = { members, coOwners: await knownCoOwners(user.id) };
  const today = swissToday();
  const shared = { currency: await totalsCurrencyOf(user.id), rates: await latestRates(), messages };
  const debts = mortgages.map((loan) => ({ currency: loan.currency, sum: loan.part ?? loan.balance }));
  const isConverted = debts.some((debt) => debt.currency !== currency);
  const owners = byOwner(
    value ? value.parts.map((part) => ({ ...part, currency })) : [],
    mortgages.flatMap((loan) => loan.parts.map((part) => ({ ...part, currency: loan.currency }))),
  );
  const tenancies = await tenanciesOf(user.id, id);
  return (
    <SignedInPage
      user={user}
      messages={messages}
      title={name}
      current="properties"
      above={
        <BackLink href={localePath(locale, "/properties")} className="mb-4 min-h-6">
          {texts.back}
        </BackLink>
      }
    >
      <p className="-mt-4 mb-8 text-sm text-rock-600">
        {texts.kinds[kind]} · {texts.countries[country]}
        {address && <span className="block break-words">{address}</span>}
      </p>
      <div className="space-y-12">
        <Group title={texts.groups.value}>
          {value ? (
            <div className="space-y-3">
              <PropertyFigures
                value={[{ currency, sum: value.value }]}
                debts={debts}
                isConverted={isConverted}
                {...shared}
              />
              <p className={hint}>
                {texts.sources[value.source]}, {formatDay(value.day, messages)}
                {isConverted && shared.rates && (
                  <span className="block">
                    {fill(home.converted, { currency: shared.currency, date: formatDay(shared.rates.day, messages) })}
                  </span>
                )}
              </p>
            </div>
          ) : (
            <p className="text-rock-700">{texts.noValueHint}</p>
          )}
          <PropertyValues id={id} currency={currency} values={values} today={today} messages={messages} />
          <section className="space-y-3">
            <h3 className={heading}>
              <Explained title={texts.ownersTitle} closeLabel={common.close}>
                <p>{texts.ownersHint}</p>
              </Explained>
            </h3>
            <ul className={list}>
              {(value ? owners : ownership.map(({ owner }) => ({ owner, value: [], debts: [] }))).map(
                ({ owner, value: worth, debts: owed }, i) => {
                  const share = ownership.find((each) => each.owner.id === owner.id);
                  const sums = (parts: { currency: string; amount: string }[]) =>
                    parts.map((part) => ({ currency: part.currency, sum: part.amount }));
                  return (
                    <li
                      key={owner.id ?? `open-${i}`}
                      className="flex justify-between gap-3 px-4 py-3 text-sm text-rock-900"
                    >
                      <span className="min-w-0">
                        <span className="block text-base font-medium break-words">{owner.name ?? texts.ownerOpen}</span>{" "}
                        <span className="block text-rock-600">
                          {share
                            ? fill(texts.percent, { share: formatFigure(percentOf(share), messages) })
                            : texts.onlyDebt}
                          {!owner.isFamily && ` · ${texts.outside}`}
                        </span>
                      </span>{" "}
                      {value && (
                        <span className="shrink-0 text-right">
                          <span className="block text-base font-medium">
                            <TogetherIn amounts={sums([...worth, ...owed])} isConverted={isConverted} {...shared} />
                          </span>{" "}
                          {owed.length > 0 && (
                            <>
                              {worth.length > 0 && (
                                <SmallFigure term={texts.value}>
                                  <TogetherIn amounts={sums(worth)} {...shared} />
                                </SmallFigure>
                              )}{" "}
                              <SmallFigure term={texts.mortgages}>
                                <TogetherIn amounts={sums(owed)} {...shared} />
                              </SmallFigure>
                            </>
                          )}
                        </span>
                      )}
                    </li>
                  );
                },
              )}
            </ul>
            <PropertyShares
              key={JSON.stringify(shares)}
              id={id}
              shares={shares}
              people={people}
              today={today}
              messages={messages}
            />
          </section>
          <PropertyMortgages
            propertyId={id}
            mortgages={mortgages}
            assignable={assignable}
            people={people}
            messages={messages}
          />
        </Group>
        <Group title={texts.groups.rent}>
          <PropertyRent
            propertyId={id}
            currency={currency}
            rent={await rentOf(user.id, property, all)}
            unassigned={await unassignedPayments(user.id)}
            messages={messages}
          />
          <PropertyTenancies
            property={{ id, name, country, currency }}
            others={all.filter((each) => each.id !== id && each.currency === currency)}
            tenancies={tenancies}
            changes={await indexChanges(tenancies, all)}
            today={today}
            messages={messages}
          />
        </Group>
        <Group title={texts.groups.details}>
          <PropertyYears
            id={id}
            country={country}
            currency={currency}
            years={await yearsOf(user.id, id)}
            today={today}
            messages={messages}
          />
          <PropertyContacts propertyId={id} contacts={await contactsOf(user.id, id)} messages={messages} />
          <PropertyDocuments propertyId={id} {...await documentsOf(user.id, id)} messages={messages} />
          <PropertyForm id={id} details={{ name, kind, country, address }} messages={messages} />
        </Group>
      </div>
    </SignedInPage>
  );
}
