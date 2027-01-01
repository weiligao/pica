import Link from "next/link";
import { AppPage } from "@/app/components/AppPage";
import { BackLink } from "@/app/components/BackLink";
import { Disclosure } from "@/app/components/Disclosure";
import { Explained } from "@/app/components/Explained";
import { NewProperty } from "@/app/components/NewProperty";
import { PropertyFigures, SmallFigure, TogetherIn } from "@/app/components/PropertyFigures";
import { heading, hint, list } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { fill, formatDay, getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { swissToday } from "@/lib/properties";
import { propertiesFor } from "@/server/accounts";
import { requireUser } from "@/server/auth/page";
import { family } from "@/server/auth/users";
import { convertibleCurrencies, latestRates, totalsCurrencyOf } from "@/server/currencies";
import { knownCoOwners } from "@/server/properties";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).properties.title };
}

export default async function PropertiesPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const { properties: texts, common, nav, home } = messages;
  const all = await propertiesFor(user.id);
  const shared = { currency: await totalsCurrencyOf(user.id), rates: await latestRates(), messages };
  const valued = all.flatMap(({ value, ...property }) => (value ? [{ ...property, value }] : []));
  const ofFamily = (currency: string, parts: { owner: { isFamily: boolean }; amount: string }[]) =>
    parts.filter(({ owner }) => owner.isFamily).map(({ amount }) => ({ currency, sum: amount }));
  const value = valued.flatMap((property) => ofFamily(property.currency, property.value.parts));
  const debts = valued.flatMap(({ mortgages }) => mortgages.flatMap((loan) => ofFamily(loan.currency, loan.parts)));
  const needsRates = [...value, ...debts].some(({ currency }) => currency !== shared.currency);
  const names = new Intl.DisplayNames(messages.intlLocale, { type: "currency" });
  const { members } = await family();
  return (
    <AppPage
      messages={messages}
      title={texts.title}
      note={texts.intro}
      current="home"
      above={
        <BackLink href={localePath(locale, "/")} className="mb-4 min-h-6">
          {nav.home}
        </BackLink>
      }
    >
      <div className="space-y-8">
        {all.length === 0 && <p className={hint}>{texts.empty}</p>}
        {valued.length > 0 && (
          <section className="space-y-3">
            <h2 className={heading}>
              <Explained title={texts.familyTitle} closeLabel={common.close}>
                <p>{texts.familyHint}</p>
                {needsRates && shared.rates && (
                  <p>
                    {fill(home.converted, { currency: shared.currency, date: formatDay(shared.rates.day, messages) })}
                  </p>
                )}
              </Explained>
            </h2>
            <PropertyFigures value={value} debts={debts} isConverted {...shared} />
            {needsRates && !shared.rates && <p className={hint}>{home.notConverted}</p>}
          </section>
        )}
        {all.length > 0 && (
          <ul className={list}>
            {all.map(({ id, name, kind, country, currency, value: worth, mortgages }) => {
              const owed = mortgages.map((loan) => ({ currency: loan.currency, sum: loan.part ?? loan.balance }));
              return (
                <li key={id}>
                  <Link
                    href={localePath(locale, `/properties/${id}`)}
                    className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 px-4 py-3 hover:bg-rock-100"
                  >
                    <span className="min-w-0">
                      <span className="block font-medium break-words text-rock-900">{name}</span>{" "}
                      <span className="block text-sm text-rock-600">
                        {texts.kinds[kind]} · {texts.countries[country]}
                      </span>
                    </span>{" "}
                    <span className="ml-auto text-right text-sm text-rock-600">
                      {worth ? (
                        <>
                          <span className="block text-base font-medium text-rock-900">
                            <TogetherIn amounts={[{ currency, sum: worth.value }]} {...shared} />
                          </span>{" "}
                          {owed.length > 0 && (
                            <>
                              <SmallFigure term={texts.mortgages}>
                                <TogetherIn amounts={owed} {...shared} />
                              </SmallFigure>{" "}
                              <SmallFigure term={texts.left}>
                                <TogetherIn amounts={[{ currency, sum: worth.value }, ...owed]} {...shared} />
                              </SmallFigure>
                            </>
                          )}
                        </>
                      ) : (
                        texts.noValue
                      )}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        <Disclosure title={texts.add} isOpen={all.length === 0}>
          <NewProperty
            viewer={user.id}
            people={{ members, coOwners: await knownCoOwners(user.id) }}
            currencies={(await convertibleCurrencies()).map((code) => [code, `${code} · ${names.of(code) ?? code}`])}
            today={swissToday()}
            messages={messages}
          />
        </Disclosure>
      </div>
    </AppPage>
  );
}
