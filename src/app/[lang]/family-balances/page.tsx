import { AppPage } from "@/app/components/AppPage";
import { BackLink } from "@/app/components/BackLink";
import { FamilyBalances } from "@/app/components/FamilyBalances";
import { heading, hint } from "@/app/components/styles";
import { pageLocale } from "@/app/page-locale";
import { byHolder } from "@/lib/family";
import { inCurrency } from "@/lib/flows";
import { fill, getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { accountsFor } from "@/server/accounts";
import { requireUser } from "@/server/auth/page";
import { ratesForPayments, totalsCurrencyOf } from "@/server/currencies";
import { transfersBetweenPeople } from "@/server/transfers";

export async function generateMetadata() {
  return { title: getMessages(await pageLocale()).familyBalances.title };
}

export default async function FamilyBalancesPage() {
  const locale = await pageLocale();
  const user = await requireUser(locale);
  const messages = getMessages(locale);
  const texts = messages.familyBalances;
  const { flows: transfers, withoutHolder, withoutOtherSide } = await transfersBetweenPeople(user.id);
  const currency = await totalsCurrencyOf(user.id);
  const flows = inCurrency(transfers, currency, await ratesForPayments(transfers, currency));
  // Also those without a transfer.
  const people = byHolder(await accountsFor(user.id), user.id).flatMap(({ holder }) => holder ?? []);
  const notCounted = [
    withoutHolder === 1 && texts.oneWithoutHolder,
    withoutHolder > 1 && fill(texts.manyWithoutHolder, { count: String(withoutHolder) }),
    withoutOtherSide === 1 && texts.oneWithoutOtherSide,
    withoutOtherSide > 1 && fill(texts.manyWithoutOtherSide, { count: String(withoutOtherSide) }),
  ].filter((text) => text !== false);
  return (
    <AppPage
      messages={messages}
      title={texts.title}
      current="home"
      above={
        <BackLink href={localePath(locale, "/")} className="mb-4 min-h-6">
          {messages.nav.home}
        </BackLink>
      }
    >
      <div className="space-y-8">
        <p className={hint}>{texts.intro}</p>
        {flows.length === 0 && <p className="text-rock-700">{texts.empty}</p>}
        {flows.length > 0 && (
          <FamilyBalances people={people} flows={flows} viewer={user.id} currency={currency} messages={messages} />
        )}
        {notCounted.length > 0 && (
          <section className="space-y-2">
            <h2 className={heading}>{texts.missingTitle}</h2>
            <ul className={`${hint} list-disc space-y-1 pl-5`}>
              {notCounted.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </AppPage>
  );
}
